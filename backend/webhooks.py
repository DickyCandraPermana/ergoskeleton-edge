"""SSRF-guarded outbound webhook dispatcher for Discord, Slack, Telegram, and Generic JSON."""

from __future__ import annotations

import ipaddress
import socket
from typing import Any
from urllib.parse import urlparse

import httpx

from backend.storage import ErgoStorage

_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata",
    "metadata.google.internal",
    "metadata.azure.internal",
}

_BLOCKED_NETWORKS = (
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
    ipaddress.ip_network("ff00::/8"),
)


class SSRFValidationError(ValueError):
    """Raised when a webhook target URL fails SSRF safety checks."""


def _is_blocked_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        if _is_blocked_ip(ip_obj.ipv4_mapped):
            return True
    if (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    ):
        return True
    return any(ip_obj in net for net in _BLOCKED_NETWORKS)


def validate_webhook_url(url: str) -> str:
    """Validate that a webhook URL is public HTTP/HTTPS and resolves only to non-private IPs."""
    cleaned = (url or "").strip()
    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise SSRFValidationError("Webhook URL must use http or https scheme.")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise SSRFValidationError("Webhook URL must include a valid hostname.")
    if hostname in _BLOCKED_HOSTNAMES or hostname.endswith(".local") or hostname.endswith(".internal"):
        raise SSRFValidationError(f"Blocked internal/metadata hostname: {hostname}")

    # Direct IP literal check before DNS resolution
    try:
        literal_ip = ipaddress.ip_address(hostname)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_blocked_ip(literal_ip):
            raise SSRFValidationError(f"Blocked non-public IP address: {literal_ip}")
        return cleaned

    port = parsed.port or (443 if scheme == "https" else 80)
    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise SSRFValidationError(f"Unable to resolve webhook hostname '{hostname}': {exc}") from exc

    if not addr_infos:
        raise SSRFValidationError(f"No IP addresses resolved for hostname '{hostname}'.")

    for info in addr_infos:
        raw_ip = info[4][0].split("%")[0]
        ip_obj = ipaddress.ip_address(raw_ip)
        if _is_blocked_ip(ip_obj):
            raise SSRFValidationError(
                f"Resolved address {ip_obj} for '{hostname}' is in a restricted network."
            )

    return cleaned


def build_provider_payload(webhook: dict[str, Any], incident: dict[str, Any]) -> dict[str, Any]:
    """Build native JSON payload for DISCORD, SLACK, TELEGRAM, or GENERIC webhook."""
    provider = str(webhook.get("provider", "GENERIC")).upper()
    event_type = incident.get("event_type", "FALL_DETECTED")
    severity = incident.get("severity", "CRITICAL")
    camera_name = incident.get("camera_name", "Unknown Camera")
    location = incident.get("location") or "Unspecified Zone"
    fall_prob = float(incident.get("fall_prob", 0.0))
    rula_score = int(incident.get("rula_score", 1))
    trunk_deg = float(incident.get("trunk_deg", 0.0))
    neck_deg = float(incident.get("neck_deg", 0.0))
    incident_id = incident.get("incident_id", "inc_test")
    status = incident.get("status", "OPEN")
    created_at = incident.get("created_at", "")

    if provider == "DISCORD":
        return {
            "username": "ErgoSkeleton Edge AI",
            "embeds": [
                {
                    "title": f"[{severity}] {event_type} — {camera_name}",
                    "description": (
                        f"Location: **{location}**\n"
                        f"Incident ID: `{incident_id}`\n"
                        "Privacy Shield: Zero raw video persisted."
                    ),
                    "color": 0xF43F5E if severity == "CRITICAL" else 0xF59E0B,
                    "fields": [
                        {"name": "Fall Probability", "value": f"{fall_prob * 100:.1f}%", "inline": True},
                        {"name": "RULA Score", "value": str(rula_score), "inline": True},
                        {"name": "Trunk / Neck", "value": f"{trunk_deg:.1f}° / {neck_deg:.1f}°", "inline": True},
                        {"name": "Status", "value": status, "inline": True},
                    ],
                    "timestamp": created_at,
                }
            ],
        }

    if provider == "SLACK":
        summary = (
            f"[{severity}] {event_type} on {camera_name} ({location}) — "
            f"Fall prob {fall_prob * 100:.1f}%, RULA {rula_score}"
        )
        return {
            "text": summary,
            "blocks": [
                {
                    "type": "header",
                    "text": {"type": "plain_text", "text": f"{severity}: {event_type} — {camera_name}"},
                },
                {
                    "type": "section",
                    "fields": [
                        {"type": "mrkdwn", "text": f"*Location:*\n{location}"},
                        {"type": "mrkdwn", "text": f"*Fall Prob:*\n{fall_prob * 100:.1f}%"},
                        {"type": "mrkdwn", "text": f"*RULA Score:*\n{rula_score}"},
                        {"type": "mrkdwn", "text": f"*Trunk / Neck:*\n{trunk_deg:.1f}° / {neck_deg:.1f}°"},
                    ],
                },
            ],
        }

    if provider == "TELEGRAM":
        return {
            "chat_id": webhook.get("telegram_chat_id") or "",
            "text": (
                f"*{severity}: {event_type}*\n"
                f"Camera: {camera_name} ({location})\n"
                f"Fall Prob: {fall_prob * 100:.1f}% | RULA: {rula_score}\n"
                f"Trunk: {trunk_deg:.1f}° | Neck: {neck_deg:.1f}°\n"
                f"Incident: `{incident_id}`"
            ),
            "parse_mode": "Markdown",
        }

    return {
        "event": event_type,
        "privacy_mode": "ZERO_IMAGE_PERSISTENCE",
        "incident": {
            "incident_id": incident_id,
            "camera_id": incident.get("camera_id", ""),
            "camera_name": camera_name,
            "location": location,
            "event_type": event_type,
            "severity": severity,
            "fall_prob": fall_prob,
            "rula_score": rula_score,
            "trunk_deg": trunk_deg,
            "neck_deg": neck_deg,
            "status": status,
            "created_at": created_at,
        },
    }


def dispatch_webhook(
    storage: ErgoStorage,
    webhook: dict[str, Any],
    incident: dict[str, Any],
    incident_id: str | None = None,
) -> dict[str, Any]:
    """Send a single webhook with pre-flight SSRF validation and audit logging."""
    webhook_id = webhook["webhook_id"]
    target_url = webhook["target_url"]

    try:
        validated_url = validate_webhook_url(target_url)
    except SSRFValidationError as exc:
        return storage.create_webhook_log(
            webhook_id=webhook_id,
            incident_id=incident_id,
            status_code=None,
            success=False,
            response_preview=f"SSRF_BLOCKED: {exc}",
        )

    payload = build_provider_payload(webhook, incident)
    try:
        with httpx.Client(timeout=5.0, follow_redirects=False) as client:
            resp = client.post(validated_url, json=payload)
        ok = 200 <= resp.status_code < 300
        preview = (resp.text or f"HTTP {resp.status_code}")[:300]
        return storage.create_webhook_log(
            webhook_id=webhook_id,
            incident_id=incident_id,
            status_code=resp.status_code,
            success=ok,
            response_preview=preview,
        )
    except Exception as exc:  # noqa: BLE001 — outbound dispatch must never raise into caller
        return storage.create_webhook_log(
            webhook_id=webhook_id,
            incident_id=incident_id,
            status_code=None,
            success=False,
            response_preview=f"DISPATCH_ERROR: {exc}",
        )


def dispatch_incident_webhooks(storage: ErgoStorage, incident: dict[str, Any]) -> list[dict[str, Any]]:
    """Dispatch enabled webhooks matching the incident event_type."""
    logs: list[dict[str, Any]] = []
    event_type = incident.get("event_type", "FALL_DETECTED")
    incident_id = incident.get("incident_id")
    for webhook in storage.list_webhooks(enabled_only=True):
        subscribed = webhook.get("events") or ["FALL_DETECTED"]
        if event_type in subscribed or "ALL" in subscribed:
            logs.append(dispatch_webhook(storage, webhook, incident, incident_id=incident_id))
    return logs
