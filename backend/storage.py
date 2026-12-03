"""SQLite WAL storage for anonymous ErgoSkeleton session metrics (0 raw images)."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path


class ErgoStorage:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.db_path))
        con.execute("PRAGMA journal_mode=WAL;")
        return con

    def _init_db(self) -> None:
        with self._connect() as con:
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
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as con:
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
