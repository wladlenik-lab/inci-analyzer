"""
IP whitelist middleware — restricts admin endpoints to localhost only.
"""

import ipaddress
import logging
from typing import Callable

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger(__name__)

# Only these IP addresses may reach admin routes
ALLOWED_NETWORKS = [
    ipaddress.ip_network("127.0.0.1/32"),
    ipaddress.ip_network("::1/128"),  # IPv6 localhost
]


class IPWhitelistMiddleware(BaseHTTPMiddleware):
    """Blocks any request to /admin/* that doesn't come from localhost."""

    async def dispatch(self, request: Request, call_next: Callable):
        # Only apply to admin paths
        if not request.url.path.startswith("/api/v1/admin-panel"):
            return await call_next(request)

        client_host = request.client.host if request.client else "unknown"
        try:
            client_ip = ipaddress.ip_address(client_host)
            allowed = any(client_ip in network for network in ALLOWED_NETWORKS)
        except ValueError:
            allowed = False

        if not allowed:
            logger.warning(
                "Admin access blocked from IP %s to %s",
                client_host,
                request.url.path,
            )
            return JSONResponse(
                status_code=403,
                content={"detail": "Admin panel is only accessible from localhost"},
            )

        return await call_next(request)
