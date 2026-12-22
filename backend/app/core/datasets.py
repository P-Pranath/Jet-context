"""Authorize dataset access before reading files, caches, or history."""
import uuid

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Dataset, User


async def owned_dataset(
    dataset_id: uuid.UUID,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Dataset:
    result = await db.execute(
        select(Dataset).join(User, Dataset.user_id == User.id).where(
            Dataset.id == dataset_id, User.supabase_id == user["sub"]
        )
    )
    dataset = result.scalar_one_or_none()
    if dataset is None:
        raise HTTPException(status_code=404, detail="Dataset not found")
    return dataset
