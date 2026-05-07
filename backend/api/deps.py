from secrets import compare_digest

from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader

from backend.core.config import settings

api_key_header = APIKeyHeader(name="X-Admin-API-Key", auto_error=False)


async def get_admin(api_key_header: str = Security(api_key_header)) -> bool:
    """
    Dependency that validates the X-Admin-API-Key request header.

    FIX #9: Replaced direct string equality (``!=``) with ``secrets.compare_digest``.
    Plain equality comparison exits early on the first differing byte, leaking
    timing information that an attacker can exploit to brute-force the key one
    character at a time (timing attack).  ``compare_digest`` always takes
    constant time regardless of where the strings differ.
    """
    configured_key = (settings.ADMIN_API_KEY or "").strip()
    if not configured_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin API is disabled: ADMIN_API_KEY is not configured",
        )

    provided_key = (api_key_header or "").strip()

    # compare_digest requires both arguments to be the same type (str here).
    # It returns False immediately if lengths differ (length is not secret),
    # but the constant-time guarantee applies to equal-length comparisons,
    # which is the attack surface that matters.
    if not provided_key or not compare_digest(provided_key, configured_key):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Could not validate Admin credentials",
        )

    return True
