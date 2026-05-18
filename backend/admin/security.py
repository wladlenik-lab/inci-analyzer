"""
IP whitelist middleware — restricts admin endpoints to localhost only.
"""

import ipaddress
import logging
import os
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

# Allow overriding via environment variable for VPS deployment
_admin_ips = os.getenv("ADMIN_ALLOWED_IPS", "")
if _admin_ips:
    for ip in _admin_ips.split(","):
        try:
            ALLOWED_NETWORKS.append(ipaddress.ip_network(ip.strip()))
        except ValueError:
            logger.warning(f"Invalid IP in ADMIN_ALLOWED_IPS: {ip}")

class IPWhitelistMiddleware(BaseHTTPMiddleware):
    """Blocks any request to /admin/* that doesn't come from localhost or allowed IPs."""

    async def dispatch(self, request: Request, call_next: Callable):
        # Only apply to admin paths
        if not request.url.path.startswith("/api/v1/admin-panel"):
            return await call_next(request)

        # Allow Cloudflare Zero Trust (Tunnel) bypass if secret header is present
        cf_bypass_token = os.getenv("ADMIN_CF_BYPASS_TOKEN", "")
        if cf_bypass_token and request.headers.get("X-Admin-Bypass-Token") == cf_bypass_token:
            return await call_next(request)

        client_host = request.client.host if request.client else "unknown"
        
        # Check X-Forwarded-For if behind proxy
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            client_host = forwarded_for.split(",")[0].strip()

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
                content={"detail": "Admin panel is only accessible from allowed IPs or via secure tunnel"},
            )

        return await call_next(request)
