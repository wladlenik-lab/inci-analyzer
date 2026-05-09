"""
Audit Logging Service for tracking security-relevant events.
Logs profile changes, analysis operations, and authentication events.
"""

import asyncio
import json
import logging
from datetime import datetime
from enum import Enum
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


async def _persist_audit_to_db(entry: dict) -> None:
    """Fire-and-forget: save one audit event to the user_audit_logs table.
    Failures are logged but never propagate — auditing must never break the request.
    """
    try:
        from backend.core.db import AsyncSessionLocal
        from backend.models.models import UserAuditLog

        async with AsyncSessionLocal() as session:
            log = UserAuditLog(
                event_type=entry["event_type"],
                user_id=entry.get("user_id"),
                ip_address=entry.get("ip_address"),
                user_agent=entry.get("user_agent"),
                request_id=entry.get("request_id"),
                details=entry.get("details"),
            )
            session.add(log)
            await session.commit()
    except Exception as exc:
        logger.error("Failed to persist audit log to DB: %s", exc)


class AuditEventType(Enum):
    """Types of audit events."""

    PROFILE_UPDATE = "profile_update"
    ANALYSIS_CREATE = "analysis_create"
    ANALYSIS_DELETE = "analysis_delete"
    LOGIN_SUCCESS = "login_success"
    LOGIN_FAILURE = "login_failure"
    LOGOUT = "logout"
    PASSWORD_CHANGE = "password_change"
    TOKEN_REFRESH = "token_refresh"
    COSMETIC_BAG_UPDATE = "cosmetic_bag_update"
    # GDPR / Section 2 PR-F: user-initiated full account deletion ("right to
    # be forgotten").  The audit row outlives the deleted ``users`` row
    # because the FK uses ``ON DELETE SET NULL``.
    ACCOUNT_DELETE = "account_delete"
    # GDPR / Section 2 PR-G: user-initiated full data export.
    ACCOUNT_EXPORT = "account_export"


class AuditService:
    """
    SEC FIX: Audit logging service for security event tracking.
    Logs all sensitive operations for compliance and security monitoring.
    """

    @staticmethod
    def log_event(
        event_type: AuditEventType,
        user_id: Optional[int],
        ip_address: Optional[str],
        user_agent: Optional[str],
        details: Dict[str, Any],
        request_id: Optional[str] = None,
    ) -> None:
        """
        Log a security-relevant event.

        Args:
            event_type: Type of event being logged
            user_id: ID of the user performing the action
            ip_address: Client IP address
            user_agent: Client user agent string
            details: Additional event details (sanitized)
            request_id: Request ID for tracing
        """
        # Sanitize details to prevent log injection
        sanitized_details = AuditService._sanitize_details(details)

        audit_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "event_type": event_type.value,
            "user_id": user_id,
            "ip_address": ip_address,
            "user_agent": user_agent,
            "request_id": request_id,
            "details": sanitized_details,
        }

        # Log as JSON for structured logging
        logger.info(f"AUDIT_EVENT: {json.dumps(audit_entry, default=str)}")

        # FIX: Also persist to DB for compliance / long-term audit trail.
        # Fire-and-forget via asyncio.create_task so it never blocks the request.
        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                asyncio.create_task(_persist_audit_to_db(dict(audit_entry)))
        except Exception:
            pass  # Never let audit persistence crash the caller

    @staticmethod
    def _sanitize_details(details: Dict[str, Any]) -> Dict[str, Any]:
        """
        Sanitize details to prevent log injection attacks.
        Remove newlines and control characters that could break log parsing.
        """
        sanitized = {}
        for key, value in details.items():
            if isinstance(value, str):
                # Remove control characters and newlines
                sanitized[key] = "".join(
                    char
                    for char in value
                    if ord(char) >= 32 and char not in ["\n", "\r", "\t"]
                )
            elif isinstance(value, dict):
                sanitized[key] = AuditService._sanitize_details(value)
            elif isinstance(value, list):
                sanitized[key] = [
                    AuditService._sanitize_details(item)
                    if isinstance(item, dict)
                    else (
                        "".join(
                            char
                            for char in item
                            if ord(char) >= 32 and char not in ["\n", "\r", "\t"]
                        )
                        if isinstance(item, str)
                        else item
                    )
                    for item in value
                ]
            else:
                sanitized[key] = value
        return sanitized

    @staticmethod
    def log_profile_update(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        changes: Dict[str, Any],
        request_id: Optional[str] = None,
    ) -> None:
        """Log profile update event with field changes."""
        # Don't log sensitive fields like passwords
        safe_changes = {
            k: v for k, v in changes.items() if k not in ["password", "hashed_password"]
        }

        AuditService.log_event(
            event_type=AuditEventType.PROFILE_UPDATE,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={
                "updated_fields": list(safe_changes.keys()),
                "changes": safe_changes,
            },
            request_id=request_id,
        )

    @staticmethod
    def log_analysis_create(
        user_id: int,
        ip_address: Optional[str],
        analysis_type: str,
        analysis_id: Optional[int] = None,
        request_id: Optional[str] = None,
    ) -> None:
        """Log analysis creation event."""
        AuditService.log_event(
            event_type=AuditEventType.ANALYSIS_CREATE,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=None,
            details={"analysis_type": analysis_type, "analysis_id": analysis_id},
            request_id=request_id,
        )

    @staticmethod
    def _mask_email(email: str) -> str:
        """FIX: Mask email for logs — it is PII and must not appear in plaintext.
        user@example.com -> u***@e***.com
        """
        try:
            local, domain = email.split("@", 1)
            masked_local = local[0] + "***" if len(local) > 1 else "***"
            domain_parts = domain.split(".", 1)
            masked_domain = domain_parts[0][0] + "***" if domain_parts[0] else "***"
            suffix = "." + domain_parts[1] if len(domain_parts) > 1 else ""
            return f"{masked_local}@{masked_domain}{suffix}"
        except Exception:
            return "***@***.***"

    @staticmethod
    def log_login(
        user_id: Optional[int],
        email: str,
        ip_address: Optional[str],
        user_agent: Optional[str],
        success: bool,
        failure_reason: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> None:
        """Log login attempt (success or failure)."""
        event_type = (
            AuditEventType.LOGIN_SUCCESS if success else AuditEventType.LOGIN_FAILURE
        )
        # FIX: Mask email — PII must not appear in plaintext in logs
        details: dict = {"email": AuditService._mask_email(email)}
        if not success and failure_reason:
            details["failure_reason"] = failure_reason

        AuditService.log_event(
            event_type=event_type,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details=details,
            request_id=request_id,
        )

    @staticmethod
    def log_logout(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        request_id: Optional[str] = None,
    ) -> None:
        """Log logout event."""
        AuditService.log_event(
            event_type=AuditEventType.LOGOUT,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={},
            request_id=request_id,
        )

    @staticmethod
    def log_password_change(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        request_id: Optional[str] = None,
    ) -> None:
        """Log password change event (no password details logged)."""
        AuditService.log_event(
            event_type=AuditEventType.PASSWORD_CHANGE,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={"action": "password_changed"},
            request_id=request_id,
        )

    @staticmethod
    def log_token_refresh(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        request_id: Optional[str] = None,
    ) -> None:
        """Log token refresh event."""
        AuditService.log_event(
            event_type=AuditEventType.TOKEN_REFRESH,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={"action": "token_refreshed"},
            request_id=request_id,
        )

    @staticmethod
    def log_account_delete(
        user_id: int,
        email: str,
        ip_address: Optional[str],
        user_agent: Optional[str],
        request_id: Optional[str] = None,
    ) -> None:
        """Log a user-initiated account deletion (GDPR right-to-be-forgotten).

        We deliberately store only the masked e-mail and the user_id at the
        time of deletion.  The audit row survives the cascade delete because
        the FK on ``user_audit_logs.user_id`` is ``ON DELETE SET NULL`` —
        ``user_id`` will be NULL after the delete commit, but the
        ``details.user_id_at_delete`` field preserves the original id for
        compliance tracing.
        """
        AuditService.log_event(
            event_type=AuditEventType.ACCOUNT_DELETE,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={
                "email": AuditService._mask_email(email),
                "user_id_at_delete": user_id,
            },
            request_id=request_id,
        )


    @staticmethod
    def log_account_export(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        counts: Dict[str, int],
        request_id: Optional[str] = None,
    ) -> None:
        """Log a user-initiated GDPR data export.

        ``counts`` carries shape-only metadata (number of analyses, history
        entries, products, routines).  We avoid persisting the actual
        exported rows to keep the audit table small and to avoid
        duplicating PII that already lives in its origin tables.
        """
        AuditService.log_event(
            event_type=AuditEventType.ACCOUNT_EXPORT,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={"counts": dict(counts)},
            request_id=request_id,
        )

    @staticmethod
    def log_cosmetic_bag_update(
        user_id: int,
        ip_address: Optional[str],
        user_agent: Optional[str],
        action: str,
        product_count: int,
        request_id: Optional[str] = None,
    ) -> None:
        """Log cosmetic bag update event."""
        AuditService.log_event(
            event_type=AuditEventType.COSMETIC_BAG_UPDATE,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            details={"action": action, "product_count": product_count},
            request_id=request_id,
        )
