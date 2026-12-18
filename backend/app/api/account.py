"""Account management endpoints — deletion with full cascade."""
import logging
import os

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Dataset, DatasetProfile, Query, UsageLog
from app.services import cache_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Account"])

settings = get_settings()


@router.delete("/account", status_code=status.HTTP_200_OK)
async def delete_account(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete the authenticated user's account and ALL associated data.

    Cascade:
    1. Delete the Supabase Auth user (so they cannot log in again)
    2. Delete all files on disk
    3. Clear all Redis caches (profiles, search indices)
    4. Delete all DB records (queries, profiles, datasets, usage_logs, user)
    """
    supabase_id: str = user["sub"]

    # ── Step 0: Find the internal user ──
    result = await db.execute(select(User).where(User.supabase_id == supabase_id))
    db_user = result.scalar_one_or_none()

    if db_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found in database",
        )

    user_id = db_user.id
    logger.info("Deleting account for user_id=%s supabase_id=%s", user_id, supabase_id)

    # ── Step 1: Delete from Supabase Auth ──
    await _delete_supabase_auth_user(supabase_id)

    # ── Step 2: Delete files + Redis per dataset ──
    ds_result = await db.execute(select(Dataset).where(Dataset.user_id == user_id))
    datasets = ds_result.scalars().all()

    for ds in datasets:
        ds_id_str = str(ds.id)

        # Delete file on disk
        if ds.file_path and os.path.exists(ds.file_path):
            try:
                os.remove(ds.file_path)
                logger.info("Deleted file: %s", ds.file_path)
            except OSError as exc:
                logger.warning("Could not delete file %s: %s", ds.file_path, exc)

        # Clear Redis caches
        try:
            client = await cache_service.get_redis()
            await client.delete(f"profile:{ds_id_str}")
            await client.delete(f"data:{ds_id_str}:rows")
            await client.delete(f"index:{ds_id_str}:words")
        except Exception as exc:
            logger.warning("Redis cleanup for dataset %s: %s", ds_id_str, exc)

    # ── Step 3: Delete all DB records ──
    # Explicit deletes for safety (ORM cascade should handle, but belt-and-suspenders)
    for ds in datasets:
        await db.execute(sa_delete(Query).where(Query.dataset_id == ds.id))
        await db.execute(sa_delete(DatasetProfile).where(DatasetProfile.dataset_id == ds.id))

    await db.execute(sa_delete(Dataset).where(Dataset.user_id == user_id))
    await db.execute(sa_delete(UsageLog).where(UsageLog.user_id == user_id))
    await db.execute(sa_delete(User).where(User.id == user_id))

    await db.commit()

    logger.info("Account fully deleted: user_id=%s, datasets=%d", user_id, len(datasets))

    return {
        "detail": "Account and all associated data permanently deleted",
        "datasets_deleted": len(datasets),
    }


async def _delete_supabase_auth_user(supabase_id: str) -> None:
    """Call Supabase Admin API to permanently delete the auth user.

    Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in env.
    """
    supabase_url = settings.supabase_url
    service_role_key = settings.supabase_service_role_key

    if not supabase_url or not service_role_key:
        logger.warning(
            "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured — "
            "cannot delete Supabase Auth user. Only DB data will be deleted."
        )
        return

    admin_url = f"{supabase_url.rstrip('/')}/auth/v1/admin/users/{supabase_id}"

    async with httpx.AsyncClient() as client:
        resp = await client.delete(
            admin_url,
            headers={
                "Authorization": f"Bearer {service_role_key}",
                "apikey": service_role_key,
            },
            timeout=15.0,
        )

    if resp.status_code in (200, 204):
        logger.info("Supabase auth user deleted: %s", supabase_id)
    elif resp.status_code == 404:
        # User may have been already removed from Supabase Auth
        logger.info("Supabase auth user not found (already deleted?): %s", supabase_id)
    else:
        logger.error(
            "Supabase auth user deletion failed (%s): %s",
            resp.status_code,
            resp.text,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to delete auth user: Supabase returned {resp.status_code}",
        )
