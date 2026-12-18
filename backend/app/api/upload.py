"""CSV upload endpoint — validates, saves, profiles (Polars + DuckDB), and returns metadata."""
import logging
import os
import uuid

import polars as pl
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.schemas.schemas import DatasetUploadResponse, DatasetProfileResponse, DatasetListResponse, DatasetListItem
from app.services import csv_service, profiling_service, cache_service
from app.models.models import Dataset, DatasetProfile, UsageLog
from sqlalchemy import select, delete as sa_delete

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Upload"])


@router.post("/upload", response_model=DatasetUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_csv(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DatasetUploadResponse:
    """Upload a CSV file, parse it, profile it, and return the dataset metadata."""
    user_id_str: str = user["sub"]

    # 1. Validate
    try:
        csv_service.validate_file(file)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    # 2. Get or create the user record
    db_user = await csv_service.get_or_create_user(db, user_id_str, user.get("email"))

    # 3. Save file to disk
    try:
        file_path, file_size = await csv_service.save_upload(file)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=str(exc))

    # 4. Profile the CSV using Polars + DuckDB (single pass, memory efficient)
    try:
        columns_meta, sample_rows, summary_text, col_uniques = profiling_service.profile_dataset(file_path)
        # Get row/column counts from the profiling results (avoids re-scanning)
        lf = csv_service.scan_csv_lazy(file_path)
        schema = lf.collect_schema()
        row_count = lf.select(pl.len()).collect().item()
        column_count = len(schema.names())
    except Exception as exc:
        logger.error("CSV profiling failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to parse CSV: {exc}",
        )

    if row_count == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="CSV file is empty.",
        )

    # 5. Create dataset record
    dataset = await csv_service.create_dataset_record(
        db=db,
        user_id=db_user.id,
        filename=file.filename or "unknown.csv",
        file_path=file_path,
        file_size_bytes=file_size,
        row_count=row_count,
        column_count=column_count,
    )

    # 6. Background search indexing (Polars batched reading)
    background_tasks.add_task(_background_index_dataset, str(dataset.id), file_path)

    # 7. Save profiling results to DB
    await profiling_service.save_profile(db, dataset.id, columns_meta, sample_rows, summary_text, col_uniques)

    # 8. Cache the profile
    profile_cache_key = f"profile:{dataset.id}"
    profile_data = {
        "columns": [m.model_dump() for m in columns_meta],
        "sample_rows": sample_rows,
        "summary": summary_text,
        "row_count": row_count,
        "column_count": column_count,
    }
    await cache_service.cache_set(profile_cache_key, profile_data)

    # 9. Log usage
    usage = UsageLog(user_id=db_user.id, action="upload", metadata_={"filename": file.filename, "size": file_size})
    db.add(usage)

    logger.info("Upload complete (Polars+DuckDB): dataset=%s rows=%d cols=%d", dataset.id, row_count, column_count)

    return DatasetUploadResponse(
        dataset_id=dataset.id,
        filename=file.filename or "unknown.csv",
        file_size_bytes=file_size,
        row_count=row_count,
        column_count=column_count,
        status="processed",
    )


async def _background_index_dataset(dataset_id: str, file_path: str):
    """Background task to index the dataset for search using Polars batched reading."""
    from app.services import search_service, csv_service
    try:
        index_offset = 0
        reader = csv_service.read_csv_batched(file_path, batch_size=10_000)
        while True:
            batches = reader.next_batches(1)
            if not batches:
                break
            for chunk in batches:
                # Sanitize column headers
                from app.services.csv_service import _sanitize_header
                rename_map = {c: _sanitize_header(c) for c in chunk.columns}
                chunk = chunk.rename(rename_map)
                await search_service.index_chunk(dataset_id, chunk, index_offset)
                index_offset += len(chunk)
        logger.info("Background indexing complete for dataset %s", dataset_id)
    except Exception as exc:
        logger.error("Background indexing failed for dataset %s: %s", dataset_id, exc)


@router.get("/datasets", response_model=DatasetListResponse)
async def list_datasets(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DatasetListResponse:
    """List all datasets for the authenticated user."""
    db_user = await csv_service.get_or_create_user(db, user["sub"], user.get("email"))
    result = await db.execute(
        select(Dataset)
        .where(Dataset.user_id == db_user.id)
        .order_by(Dataset.created_at.desc())
    )
    datasets = result.scalars().all()
    items = [
        DatasetListItem(
            id=d.id,
            filename=d.filename,
            file_size_bytes=d.file_size_bytes,
            row_count=d.row_count,
            column_count=d.column_count,
            status=d.status,
            created_at=d.created_at,
        )
        for d in datasets
    ]
    return DatasetListResponse(datasets=items, total=len(items))


@router.get("/datasets/{dataset_id}/profile", response_model=DatasetProfileResponse)
async def get_profile(
    dataset_id: uuid.UUID,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DatasetProfileResponse:
    """Return the profiling metadata for a dataset."""
    # Check cache first
    cache_key = f"profile:{dataset_id}"
    cached = await cache_service.cache_get(cache_key)
    if cached:
        return DatasetProfileResponse(
            dataset_id=dataset_id,
            row_count=cached["row_count"],
            column_count=cached["column_count"],
            columns=cached["columns"],
            sample_rows=cached["sample_rows"],
            summary=cached.get("summary"),
        )

    # Fallback to DB
    result = await db.execute(
        select(DatasetProfile).where(DatasetProfile.dataset_id == dataset_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset profile not found")

    ds_result = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
    dataset = ds_result.scalar_one_or_none()
    if dataset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    return DatasetProfileResponse(
        dataset_id=dataset_id,
        row_count=dataset.row_count or 0,
        column_count=dataset.column_count or 0,
        columns=profile.columns_metadata,
        sample_rows=profile.sample_rows,
        summary=profile.summary_text,
    )


@router.delete("/datasets/{dataset_id}", status_code=status.HTTP_200_OK)
async def delete_dataset(
    dataset_id: uuid.UUID,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a dataset, its profile, file on disk, and Redis caches."""
    db_user = await csv_service.get_or_create_user(db, user["sub"], user.get("email"))

    # Verify dataset exists and belongs to user
    result = await db.execute(
        select(Dataset).where(Dataset.id == dataset_id, Dataset.user_id == db_user.id)
    )
    dataset = result.scalar_one_or_none()
    if dataset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    file_path = dataset.file_path

    # 1. Delete profile from DB
    await db.execute(
        sa_delete(DatasetProfile).where(DatasetProfile.dataset_id == dataset_id)
    )

    # 2. Delete dataset record from DB
    await db.execute(
        sa_delete(Dataset).where(Dataset.id == dataset_id)
    )

    await db.commit()

    # 3. Delete file from disk
    if file_path and os.path.exists(file_path):
        try:
            os.remove(file_path)
            logger.info("Deleted file: %s", file_path)
        except OSError as exc:
            logger.warning("Could not delete file %s: %s", file_path, exc)

    # 4. Clear Redis caches
    try:
        client = await cache_service.get_redis()
        ds_str = str(dataset_id)
        # Profile cache
        await client.delete(f"profile:{ds_str}")
        # Search index
        await client.delete(f"data:{ds_str}:rows")
        await client.delete(f"index:{ds_str}:words")
        logger.info("Cleared Redis caches for dataset %s", ds_str)
    except Exception as exc:
        logger.warning("Redis cache cleanup partial for %s: %s", dataset_id, exc)

    return {"detail": "Dataset deleted", "dataset_id": str(dataset_id)}
