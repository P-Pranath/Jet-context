"""Server-side operations on a verified Supabase subject."""
from uuid import UUID

import httpx
from fastapi import HTTPException

from app.core.config import get_settings


async def _admin_user(method: str, subject: str) -> httpx.Response:
    settings = get_settings()
    key = settings.supabase_service_role_key
    if not settings.supabase_url or not key:
        raise HTTPException(503, "Account management is unavailable. Contact the administrator.")
    try:
        user_id = UUID(subject)
    except ValueError as exc:
        raise HTTPException(401, "Invalid session.") from exc
    headers = {"apikey": key}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            return await client.request(
                method, f"{settings.supabase_url}/auth/v1/admin/users/{user_id}", headers=headers
            )
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Account service temporarily unavailable.") from exc


async def delete_auth_user(subject: str) -> None:
    response = await _admin_user("DELETE", subject)
    if response.status_code not in (200, 204):
        raise HTTPException(502, "Could not confirm account deletion. Contact the administrator.")


async def verify_new_profile(subject: str) -> None:
    """Do not recreate a deleted identity from a still-valid, locally verified JWT."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        # Legacy deployments without admin credentials cannot delete Auth users here.
        return
    response = await _admin_user("GET", subject)
    if response.status_code == 404:
        raise HTTPException(401, "This session is no longer active.")
    if response.status_code != 200:
        raise HTTPException(503, "Could not verify your account. Contact the administrator.")
    user = response.json()
    if user.get("id") != subject or user.get("deleted_at"):
        raise HTTPException(401, "This session is no longer active.")
