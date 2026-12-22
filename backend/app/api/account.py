"""Account management endpoints — deletion with full cascade."""
import logging
import os

from fastapi import APIRouter, Depends, status
from sqlalchemy import select, delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth_users import delete_auth_user
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, Dataset, DatasetProfile, Query, UsageLog

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Account"])


@router.delete("/account", status_code=status.HTTP_200_OK)
async def delete_account(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete the identity and database rows before cleaning up files and caches."""
    supabase_id: str = user["sub"]

    result = await db.execute(select(User).where(User.supabase_id == supabase_id))
    db_user = result.scalar_one_or_none()

    if db_user is None:
        await delete_auth_user(supabase_id)
        # A signup can be deleted before its first dashboard request.
        return {"deleted": True, "datasets_deleted": 0, "cleanup_pending": False}

    user_id = db_user.id
    cleanup_pending = False
    ds_result = await db.execute(select(Dataset).where(Dataset.user_id == user_id))
    datasets = ds_result.scalars().all()

    for ds in datasets:
        await db.execute(sa_delete(Query).where(Query.dataset_id == ds.id))
        await db.execute(sa_delete(DatasetProfile).where(DatasetProfile.dataset_id == ds.id))

    await db.execute(sa_delete(Dataset).where(Dataset.user_id == user_id))
    await db.execute(sa_delete(UsageLog).where(UsageLog.user_id == user_id))
    await db.execute(sa_delete(User).where(User.id == user_id))

    # Stage SQL first. A rejected Auth deletion rolls back through get_db.
    await delete_auth_user(supabase_id)
    await db.commit()

    for ds in datasets:
        ds_id_str = str(ds.id)

        # Delete file on disk
        if ds.file_path and os.path.exists(ds.file_path):
            try:
                os.remove(ds.file_path)
                logger.info("Deleted file: %s", ds.file_path)
            except OSError as exc:
                cleanup_pending = True
                logger.warning("Could not delete file %s: %s", ds.file_path, type(exc).__name__)

        from app.services.cache_service import clear_dataset_cache
        if not await clear_dataset_cache(ds_id_str):
            cleanup_pending = True

    return {
        "deleted": True,
        "cleanup_pending": cleanup_pending,
        "datasets_deleted": len(datasets),
    }
