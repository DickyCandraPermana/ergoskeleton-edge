"""SQLite WAL storage for ErgoSkeleton Privacy-First AI CCTV SaaS (0 raw images)."""

from __future__ import annotations

import json
import os
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent


def default_db_path() -> Path:
    """Resolve DB path from ERGO_DB_PATH env var or repository data directory."""
    env_val = os.environ.get("ERGO_DB_PATH")
    if env_val:
        return Path(env_val)
    return ROOT_DIR / "data" / "ergoskeleton.db"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_utc(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


class ErgoStorage:
    """Thread/process-safe SQLite WAL persistence storing zero raw images or video."""

    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = Path(db_path) if db_path is not None else default_db_path()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.db_path), timeout=5.0)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA journal_mode=WAL;")
        con.execute("PRAGMA busy_timeout=3000;")
        return con

    @contextmanager
    def _tx(self) -> Iterator[sqlite3.Connection]:
        con = self._connect()
        try:
            yield con
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()

    def _init_db(self) -> None:
        with self._tx() as con:
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS session_summary (
                    session_id TEXT PRIMARY KEY,
                    workstation_mode TEXT NOT NULL,
                    duration_sec REAL NOT NULL,
                    mean_neck_deg REAL NOT NULL,
                    mean_trunk_deg REAL NOT NULL,
                    mean_rula REAL NOT NULL,
                    high_risk_pct REAL NOT NULL,
                    fall_count INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS cameras (
                    camera_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
                    source_type TEXT NOT NULL,
                    privacy_mode TEXT NOT NULL,
                    fall_threshold REAL NOT NULL DEFAULT 0.55,
                    cooldown_sec INTEGER NOT NULL DEFAULT 15,
                    status TEXT NOT NULL DEFAULT 'STANDBY',
                    roi_polygon TEXT,
                    last_seen_at TEXT,
                    total_inferences INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS incidents (
                    incident_id TEXT PRIMARY KEY,
                    camera_id TEXT NOT NULL,
                    camera_name TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
                    event_type TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    fall_prob REAL NOT NULL DEFAULT 0.0,
                    rula_score INTEGER NOT NULL DEFAULT 1,
                    trunk_deg REAL NOT NULL DEFAULT 0.0,
                    neck_deg REAL NOT NULL DEFAULT 0.0,
                    status TEXT NOT NULL DEFAULT 'OPEN',
                    notes TEXT NOT NULL DEFAULT '',
                    skeleton_snapshot_json TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS webhooks (
                    webhook_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    provider TEXT NOT NULL,
                    target_url TEXT NOT NULL,
                    telegram_chat_id TEXT,
                    enabled INTEGER NOT NULL DEFAULT 1,
                    events_json TEXT NOT NULL DEFAULT '["FALL_DETECTED"]',
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS webhook_logs (
                    log_id TEXT PRIMARY KEY,
                    webhook_id TEXT NOT NULL,
                    incident_id TEXT,
                    status_code INTEGER,
                    success INTEGER NOT NULL,
                    response_preview TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS workspace_settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    workspace_name TEXT NOT NULL,
                    operator_name TEXT NOT NULL,
                    default_privacy_mode TEXT NOT NULL,
                    default_fall_threshold REAL NOT NULL,
                    audio_alarm_enabled INTEGER NOT NULL,
                    browser_notifications_enabled INTEGER NOT NULL,
                    edge_api_key TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            self._seed_if_empty(con)

    def _seed_if_empty(self, con: sqlite3.Connection) -> None:
        now = _utc_now()
        cam_count = con.execute("SELECT COUNT(*) FROM cameras").fetchone()[0]
        if cam_count == 0:
            starter_cameras = [
                (
                    "cam_lobby_01",
                    "Lobby Entrance CCTV-01",
                    "Main Lobby — Ground Floor",
                    "WEBCAM",
                    "PRIVACY_WIREFRAME",
                    0.55,
                    15,
                    "ONLINE",
                    None,
                    now,
                    0,
                    now,
                ),
                (
                    "cam_ward_02",
                    "Care Ward 3B CCTV-02",
                    "Elderly Care Wing 3B",
                    "VIDEO_FILE",
                    "PRIVACY_SILHOUETTE",
                    0.55,
                    15,
                    "STANDBY",
                    None,
                    now,
                    0,
                    now,
                ),
                (
                    "cam_warehouse_03",
                    "Warehouse Bay A CCTV-03",
                    "Logistics Bay A",
                    "URFD_BENCHMARK",
                    "PRIVACY_WIREFRAME",
                    0.55,
                    15,
                    "ONLINE",
                    None,
                    now,
                    0,
                    now,
                ),
            ]
            con.executemany(
                """
                INSERT INTO cameras
                (camera_id, name, location, source_type, privacy_mode, fall_threshold,
                 cooldown_sec, status, roi_polygon, last_seen_at, total_inferences, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                starter_cameras,
            )

        ws_count = con.execute("SELECT COUNT(*) FROM workspace_settings WHERE id = 1").fetchone()[0]
        if ws_count == 0 and cam_count == 0:
            self._insert_default_workspace(con, now)
        elif ws_count == 0:
            self._insert_default_workspace(con, now)

    @staticmethod
    def _insert_default_workspace(con: sqlite3.Connection, now: str) -> None:
        con.execute(
            """
            INSERT INTO workspace_settings
            (id, workspace_name, operator_name, default_privacy_mode, default_fall_threshold,
             audio_alarm_enabled, browser_notifications_enabled, edge_api_key, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "ErgoSkeleton Facility Command",
                "K3 Safety Operator",
                "PRIVACY_WIREFRAME",
                0.55,
                1,
                1,
                f"ergo_live_{secrets.token_hex(16)}",
                now,
            ),
        )

    # ------------------------------------------------------------------
    # Sessions (existing behavior preserved)
    # ------------------------------------------------------------------
    def save_session(
        self,
        session_id: str,
        workstation_mode: str,
        duration_sec: float,
        mean_neck_deg: float,
        mean_trunk_deg: float,
        mean_rula: float,
        high_risk_pct: float,
        fall_count: int,
    ) -> None:
        now = _utc_now()
        with self._tx() as con:
            con.execute(
                """
                INSERT OR REPLACE INTO session_summary
                (session_id, workstation_mode, duration_sec, mean_neck_deg,
                 mean_trunk_deg, mean_rula, high_risk_pct, fall_count, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    workstation_mode,
                    duration_sec,
                    mean_neck_deg,
                    mean_trunk_deg,
                    mean_rula,
                    high_risk_pct,
                    fall_count,
                    now,
                ),
            )

    def list_sessions(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._tx() as con:
            rows = con.execute(
                "SELECT * FROM session_summary ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    # ------------------------------------------------------------------
    # Cameras
    # ------------------------------------------------------------------
    @staticmethod
    def _row_to_camera(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        raw_roi = d.get("roi_polygon")
        d["roi_polygon"] = json.loads(raw_roi) if raw_roi else None
        return d

    def list_cameras(self) -> list[dict[str, Any]]:
        with self._tx() as con:
            rows = con.execute("SELECT * FROM cameras ORDER BY created_at ASC").fetchall()
            return [self._row_to_camera(r) for r in rows]

    def get_camera(self, camera_id: str) -> Optional[dict[str, Any]]:
        with self._tx() as con:
            row = con.execute(
                "SELECT * FROM cameras WHERE camera_id = ?", (camera_id,)
            ).fetchone()
            return self._row_to_camera(row) if row else None

    def create_camera(
        self,
        name: str,
        location: str = "",
        source_type: str = "WEBCAM",
        privacy_mode: str = "PRIVACY_WIREFRAME",
        fall_threshold: float = 0.55,
        cooldown_sec: int = 15,
        status: str = "STANDBY",
        roi_polygon: Optional[Any] = None,
        camera_id: Optional[str] = None,
    ) -> dict[str, Any]:
        cid = camera_id or f"cam_{uuid.uuid4().hex[:8]}"
        now = _utc_now()
        roi_str = json.dumps(roi_polygon) if roi_polygon is not None else None
        with self._tx() as con:
            con.execute(
                """
                INSERT INTO cameras
                (camera_id, name, location, source_type, privacy_mode, fall_threshold,
                 cooldown_sec, status, roi_polygon, last_seen_at, total_inferences, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    cid,
                    name,
                    location,
                    source_type,
                    privacy_mode,
                    fall_threshold,
                    cooldown_sec,
                    status,
                    roi_str,
                    now if status == "ONLINE" else None,
                    now,
                ),
            )
            row = con.execute(
                "SELECT * FROM cameras WHERE camera_id = ?", (cid,)
            ).fetchone()
            return self._row_to_camera(row)

    def update_camera(self, camera_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        allowed = {
            "name",
            "location",
            "source_type",
            "privacy_mode",
            "fall_threshold",
            "cooldown_sec",
            "status",
            "roi_polygon",
        }
        fields: list[str] = []
        values: list[Any] = []
        for key, val in updates.items():
            if key not in allowed:
                continue
            if key == "roi_polygon":
                fields.append("roi_polygon = ?")
                values.append(json.dumps(val) if val is not None else None)
            else:
                fields.append(f"{key} = ?")
                values.append(val)

        with self._tx() as con:
            existing = con.execute(
                "SELECT * FROM cameras WHERE camera_id = ?", (camera_id,)
            ).fetchone()
            if existing is None:
                return None
            if fields:
                values.append(camera_id)
                con.execute(
                    f"UPDATE cameras SET {', '.join(fields)} WHERE camera_id = ?",
                    values,
                )
            row = con.execute(
                "SELECT * FROM cameras WHERE camera_id = ?", (camera_id,)
            ).fetchone()
            return self._row_to_camera(row)

    def delete_camera(self, camera_id: str) -> bool:
        with self._tx() as con:
            cur = con.execute("DELETE FROM cameras WHERE camera_id = ?", (camera_id,))
            return cur.rowcount > 0

    def record_camera_heartbeat(
        self,
        camera_id: str,
        status: str = "ONLINE",
        increment_inferences: int = 0,
    ) -> Optional[dict[str, Any]]:
        now = _utc_now()
        with self._tx() as con:
            cur = con.execute(
                """
                UPDATE cameras
                SET last_seen_at = ?,
                    status = ?,
                    total_inferences = total_inferences + ?
                WHERE camera_id = ?
                """,
                (now, status, max(0, int(increment_inferences)), camera_id),
            )
            if cur.rowcount == 0:
                return None
            row = con.execute(
                "SELECT * FROM cameras WHERE camera_id = ?", (camera_id,)
            ).fetchone()
            return self._row_to_camera(row)

    # ------------------------------------------------------------------
    # Incidents
    # ------------------------------------------------------------------
    @staticmethod
    def _row_to_incident(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        raw_skel = d.pop("skeleton_snapshot_json", None)
        d["skeleton_snapshot"] = json.loads(raw_skel) if raw_skel else None
        return d

    def is_camera_in_cooldown(self, camera_id: str, cooldown_sec: int) -> bool:
        if cooldown_sec <= 0:
            return False
        with self._tx() as con:
            row = con.execute(
                """
                SELECT created_at FROM incidents
                WHERE camera_id = ?
                ORDER BY created_at DESC
                LIMIT 1
                """,
                (camera_id,),
            ).fetchone()
            if row is None:
                return False
            last_dt = _parse_utc(row["created_at"])
            elapsed = (datetime.now(timezone.utc) - last_dt).total_seconds()
            return elapsed < float(cooldown_sec)

    def create_incident(
        self,
        camera_id: str,
        camera_name: str,
        location: str,
        event_type: str,
        severity: str,
        fall_prob: float,
        rula_score: int,
        trunk_deg: float,
        neck_deg: float,
        status: str = "OPEN",
        notes: str = "",
        skeleton_snapshot: Optional[list[list[float]]] = None,
    ) -> dict[str, Any]:
        iid = f"inc_{uuid.uuid4().hex[:10]}"
        now = _utc_now()
        skel_str = json.dumps(skeleton_snapshot) if skeleton_snapshot is not None else None
        with self._tx() as con:
            con.execute(
                """
                INSERT INTO incidents
                (incident_id, camera_id, camera_name, location, event_type, severity,
                 fall_prob, rula_score, trunk_deg, neck_deg, status, notes,
                 skeleton_snapshot_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    iid,
                    camera_id,
                    camera_name,
                    location,
                    event_type,
                    severity,
                    float(fall_prob),
                    int(rula_score),
                    float(trunk_deg),
                    float(neck_deg),
                    status,
                    notes,
                    skel_str,
                    now,
                    now,
                ),
            )
            row = con.execute(
                "SELECT * FROM incidents WHERE incident_id = ?", (iid,)
            ).fetchone()
            return self._row_to_incident(row)

    def list_incidents(
        self,
        status: Optional[str] = None,
        severity: Optional[str] = None,
        camera_id: Optional[str] = None,
        event_type: Optional[str] = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if status and status != "ALL":
            clauses.append("status = ?")
            params.append(status)
        if severity and severity != "ALL":
            clauses.append("severity = ?")
            params.append(severity)
        if camera_id:
            clauses.append("camera_id = ?")
            params.append(camera_id)
        if event_type:
            clauses.append("event_type = ?")
            params.append(event_type)

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.append(limit)
        with self._tx() as con:
            rows = con.execute(
                f"SELECT * FROM incidents {where} ORDER BY created_at DESC LIMIT ?",
                params,
            ).fetchall()
            return [self._row_to_incident(r) for r in rows]

    def get_incident(self, incident_id: str) -> Optional[dict[str, Any]]:
        with self._tx() as con:
            row = con.execute(
                "SELECT * FROM incidents WHERE incident_id = ?", (incident_id,)
            ).fetchone()
            return self._row_to_incident(row) if row else None

    def update_incident(
        self, incident_id: str, updates: dict[str, Any]
    ) -> Optional[dict[str, Any]]:
        fields: list[str] = []
        values: list[Any] = []
        for key in ("status", "notes"):
            if key in updates and updates[key] is not None:
                fields.append(f"{key} = ?")
                values.append(updates[key])

        with self._tx() as con:
            existing = con.execute(
                "SELECT * FROM incidents WHERE incident_id = ?", (incident_id,)
            ).fetchone()
            if existing is None:
                return None
            if fields:
                fields.append("updated_at = ?")
                values.append(_utc_now())
                values.append(incident_id)
                con.execute(
                    f"UPDATE incidents SET {', '.join(fields)} WHERE incident_id = ?",
                    values,
                )
            row = con.execute(
                "SELECT * FROM incidents WHERE incident_id = ?", (incident_id,)
            ).fetchone()
            return self._row_to_incident(row)

    def delete_incident(self, incident_id: str) -> bool:
        with self._tx() as con:
            cur = con.execute("DELETE FROM incidents WHERE incident_id = ?", (incident_id,))
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Webhooks & Delivery Logs
    # ------------------------------------------------------------------
    @staticmethod
    def _row_to_webhook(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["enabled"] = bool(d["enabled"])
        raw_events = d.pop("events_json", '["FALL_DETECTED"]')
        d["events"] = json.loads(raw_events) if raw_events else ["FALL_DETECTED"]
        return d

    def list_webhooks(self, enabled_only: bool = False) -> list[dict[str, Any]]:
        with self._tx() as con:
            sql = "SELECT * FROM webhooks"
            if enabled_only:
                sql += " WHERE enabled = 1"
            sql += " ORDER BY created_at DESC"
            rows = con.execute(sql).fetchall()
            return [self._row_to_webhook(r) for r in rows]

    def get_webhook(self, webhook_id: str) -> Optional[dict[str, Any]]:
        with self._tx() as con:
            row = con.execute(
                "SELECT * FROM webhooks WHERE webhook_id = ?", (webhook_id,)
            ).fetchone()
            return self._row_to_webhook(row) if row else None

    def create_webhook(
        self,
        name: str,
        provider: str,
        target_url: str,
        telegram_chat_id: Optional[str] = None,
        enabled: bool = True,
        events: Optional[list[str]] = None,
    ) -> dict[str, Any]:
        wid = f"whk_{uuid.uuid4().hex[:8]}"
        now = _utc_now()
        events_str = json.dumps(events if events is not None else ["FALL_DETECTED"])
        with self._tx() as con:
            con.execute(
                """
                INSERT INTO webhooks
                (webhook_id, name, provider, target_url, telegram_chat_id,
                 enabled, events_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    wid,
                    name,
                    provider,
                    target_url,
                    telegram_chat_id,
                    1 if enabled else 0,
                    events_str,
                    now,
                ),
            )
            row = con.execute(
                "SELECT * FROM webhooks WHERE webhook_id = ?", (wid,)
            ).fetchone()
            return self._row_to_webhook(row)

    def update_webhook(
        self, webhook_id: str, updates: dict[str, Any]
    ) -> Optional[dict[str, Any]]:
        fields: list[str] = []
        values: list[Any] = []
        for key in ("name", "provider", "target_url", "telegram_chat_id"):
            if key in updates and updates[key] is not None:
                fields.append(f"{key} = ?")
                values.append(updates[key])
        if "enabled" in updates and updates["enabled"] is not None:
            fields.append("enabled = ?")
            values.append(1 if updates["enabled"] else 0)
        if "events" in updates and updates["events"] is not None:
            fields.append("events_json = ?")
            values.append(json.dumps(updates["events"]))

        with self._tx() as con:
            existing = con.execute(
                "SELECT * FROM webhooks WHERE webhook_id = ?", (webhook_id,)
            ).fetchone()
            if existing is None:
                return None
            if fields:
                values.append(webhook_id)
                con.execute(
                    f"UPDATE webhooks SET {', '.join(fields)} WHERE webhook_id = ?",
                    values,
                )
            row = con.execute(
                "SELECT * FROM webhooks WHERE webhook_id = ?", (webhook_id,)
            ).fetchone()
            return self._row_to_webhook(row)

    def delete_webhook(self, webhook_id: str) -> bool:
        with self._tx() as con:
            cur = con.execute("DELETE FROM webhooks WHERE webhook_id = ?", (webhook_id,))
            return cur.rowcount > 0

    def create_webhook_log(
        self,
        webhook_id: str,
        incident_id: Optional[str],
        status_code: Optional[int],
        success: bool,
        response_preview: str,
    ) -> dict[str, Any]:
        lid = f"wlog_{uuid.uuid4().hex[:10]}"
        now = _utc_now()
        with self._tx() as con:
            con.execute(
                """
                INSERT INTO webhook_logs
                (log_id, webhook_id, incident_id, status_code, success, response_preview, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    lid,
                    webhook_id,
                    incident_id,
                    status_code,
                    1 if success else 0,
                    response_preview[:500],
                    now,
                ),
            )
            row = con.execute(
                "SELECT * FROM webhook_logs WHERE log_id = ?", (lid,)
            ).fetchone()
            d = dict(row)
            d["success"] = bool(d["success"])
            return d

    def list_webhook_logs(
        self, webhook_id: Optional[str] = None, limit: int = 50
    ) -> list[dict[str, Any]]:
        with self._tx() as con:
            if webhook_id:
                rows = con.execute(
                    "SELECT * FROM webhook_logs WHERE webhook_id = ? ORDER BY created_at DESC LIMIT ?",
                    (webhook_id, limit),
                ).fetchall()
            else:
                rows = con.execute(
                    "SELECT * FROM webhook_logs ORDER BY created_at DESC LIMIT ?",
                    (limit,),
                ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["success"] = bool(d["success"])
                out.append(d)
            return out

    # ------------------------------------------------------------------
    # Workspace Settings
    # ------------------------------------------------------------------
    @staticmethod
    def _row_to_workspace(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["audio_alarm_enabled"] = bool(d["audio_alarm_enabled"])
        d["browser_notifications_enabled"] = bool(d["browser_notifications_enabled"])
        return d

    def get_workspace_settings(self) -> dict[str, Any]:
        with self._tx() as con:
            row = con.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
            if row is None:
                self._insert_default_workspace(con, _utc_now())
                row = con.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
            return self._row_to_workspace(row)

    def update_workspace_settings(self, updates: dict[str, Any]) -> dict[str, Any]:
        self.get_workspace_settings()
        fields: list[str] = []
        values: list[Any] = []
        for key in ("workspace_name", "operator_name", "default_privacy_mode", "default_fall_threshold"):
            if key in updates and updates[key] is not None:
                fields.append(f"{key} = ?")
                values.append(updates[key])
        for bkey in ("audio_alarm_enabled", "browser_notifications_enabled"):
            if bkey in updates and updates[bkey] is not None:
                fields.append(f"{bkey} = ?")
                values.append(1 if updates[bkey] else 0)

        with self._tx() as con:
            if fields:
                fields.append("updated_at = ?")
                values.append(_utc_now())
                con.execute(
                    f"UPDATE workspace_settings SET {', '.join(fields)} WHERE id = 1",
                    values,
                )
            row = con.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
            return self._row_to_workspace(row)

    def rotate_edge_api_key(self) -> dict[str, Any]:
        self.get_workspace_settings()
        new_key = f"ergo_live_{secrets.token_hex(16)}"
        now = _utc_now()
        with self._tx() as con:
            con.execute(
                "UPDATE workspace_settings SET edge_api_key = ?, updated_at = ? WHERE id = 1",
                (new_key, now),
            )
            row = con.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
            return self._row_to_workspace(row)

    # ------------------------------------------------------------------
    # Analytics Overview
    # ------------------------------------------------------------------
    def get_analytics_aggregates(self) -> dict[str, Any]:
        with self._tx() as con:
            cam_row = con.execute(
                """
                SELECT
                    COUNT(*) AS cameras_total,
                    SUM(CASE WHEN status = 'ONLINE' THEN 1 ELSE 0 END) AS cameras_online,
                    COALESCE(SUM(total_inferences), 0) AS total_inferences
                FROM cameras
                """
            ).fetchone()
            inc_row = con.execute(
                """
                SELECT
                    COUNT(*) AS incidents_total,
                    SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS incidents_open,
                    SUM(CASE WHEN severity = 'CRITICAL' THEN 1 ELSE 0 END) AS incidents_critical,
                    SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS incidents_resolved
                FROM incidents
                """
            ).fetchone()
            ses_row = con.execute(
                """
                SELECT
                    COUNT(*) AS sessions_count,
                    COALESCE(AVG(mean_rula), 0.0) AS mean_rula
                FROM session_summary
                """
            ).fetchone()

            total_inferences = int(cam_row["total_inferences"] or 0)
            # Each 45-frame window (~1.5s @ 30fps) streamed as raw 720p video (~1.48 MB) vs ~9 KB skeleton JSON
            saved_mb = round(total_inferences * 1.48, 2)

            return {
                "cameras_total": int(cam_row["cameras_total"] or 0),
                "cameras_online": int(cam_row["cameras_online"] or 0),
                "incidents_total": int(inc_row["incidents_total"] or 0),
                "incidents_open": int(inc_row["incidents_open"] or 0),
                "incidents_critical": int(inc_row["incidents_critical"] or 0),
                "incidents_resolved": int(inc_row["incidents_resolved"] or 0),
                "sessions_count": int(ses_row["sessions_count"] or 0),
                "mean_rula": round(float(ses_row["mean_rula"] or 0.0), 2),
                "estimated_video_bandwidth_saved_mb": saved_mb,
            }
