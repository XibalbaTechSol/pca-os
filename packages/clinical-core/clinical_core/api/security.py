"""Central authorization policy for the pca-os API.

Authentication (server middleware) proves *who* the caller is. This module
decides *what* they may do. Keeping the policy in one table is deliberate:
per-router decorators were how every route ended up unprotected.

Roles: ADMIN, RN_SUPERVISOR, BILLING, PCW, CLIENT_FAMILY.

The client/family role is deny-by-default: it may reach only its own portal
surface, and client-portal handlers additionally enforce ``client_scope``.
"""

from __future__ import annotations

from typing import Any, Dict, Optional, Set

from fastapi import HTTPException, Request

STAFF_ROLES: Set[str] = {"ADMIN", "RN_SUPERVISOR", "BILLING", "PCW"}
CLIENT_ROLE = "CLIENT_FAMILY"

# Most specific prefix first. A prefix ending in "/" covers everything below.
_POLICY: tuple[tuple[str, Set[str]], ...] = (
    ("/api/auth/users", {"ADMIN"}),
    ("/api/system/", {"ADMIN"}),
    ("/api/payroll", {"ADMIN"}),
    ("/api/hr", {"ADMIN", "RN_SUPERVISOR"}),
    ("/api/scheduling", {"ADMIN", "RN_SUPERVISOR"}),
    ("/api/billing", {"ADMIN", "BILLING"}),
    ("/api/era", {"ADMIN", "BILLING"}),
    ("/api/claims", {"ADMIN", "BILLING"}),
    ("/api/payer", {"ADMIN", "BILLING"}),
    ("/api/governance/", {"ADMIN", "RN_SUPERVISOR"}),
    ("/api/client/", STAFF_ROLES),
)

#: Paths a CLIENT_FAMILY login may reach (its own portal only).
CLIENT_ALLOWED_PREFIXES: tuple[str, ...] = (
    "/api/client/",
    "/api/nurse-rachel/",
    "/api/auth/me",
    "/api/auth/logout",
    "/api/auth/session",
    "/api/health",
    "/api/healthz",
)

#: Everything else under /api requires a staff role.
DEFAULT_STAFF_ROLES: Set[str] = STAFF_ROLES


def required_roles(path: str) -> Optional[Set[str]]:
    """Return the roles allowed for ``path``, or None when unconstrained."""
    for prefix, roles in _POLICY:
        if path.startswith(prefix):
            return roles
    if path.startswith("/api/"):
        return DEFAULT_STAFF_ROLES
    return None


def authorize(path: str, claims: Dict[str, Any]) -> tuple[bool, str]:
    """Return (allowed, reason) for one authenticated request."""
    role = str(claims.get("role") or "")
    if role == CLIENT_ROLE:
        if any(path.startswith(prefix) for prefix in CLIENT_ALLOWED_PREFIXES):
            return True, ""
        return False, "client role may only use the client portal"
    required = required_roles(path)
    if required is None or role in required:
        return True, ""
    return False, f"role {role or 'unknown'} is not permitted for {path}"


def client_scope_allows(claims: Dict[str, Any], client_id: str) -> bool:
    """True when the caller may act on ``client_id``.

    Client/family logins are bound to exactly one client. Staff are not
    client-scoped yet (tracked separately), so this only constrains the client
    role -- it never widens it.
    """
    if str(claims.get("role") or "") != CLIENT_ROLE:
        return True
    scope = str(claims.get("client_scope") or "").strip()
    return bool(scope) and scope == str(client_id)


def require_roles(*roles: str):
    """Endpoint-level role check for actions finer-grained than a path prefix.

    Returns a FastAPI dependency. When auth is disabled (development) there is
    no principal, so the check is a no-op; in production the middleware has
    already populated ``request.state.auth_user``.
    """
    allowed = set(roles)

    def _dependency(request: Request) -> None:
        claims = getattr(request.state, "auth_user", None) or {}
        if not claims:
            return
        if str(claims.get("role") or "") not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient role for this action")

    return _dependency
