from datetime import datetime
from typing import Optional
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import NotFoundException
from app.repositories.transcription_repo import TranscriptionRepository
from app.schemas.transcription import (
    ExportFormat,
    LanguageMode,
    PaginatedTranscriptions,
    SortOption,
    TranscriptionCreate,
    TranscriptionDetail,
    TranscriptionStatus,
    TranscriptionUpdate,
)
from app.services.transcription_service import format_export

router = APIRouter(prefix="/transcriptions", tags=["Transcriptions"])


async def _get_or_404(
    repo: TranscriptionRepository, transcription_id: UUID
):
    record = await repo.get_by_id(transcription_id)
    if record is None:
        raise NotFoundException(
            code="TRANSCRIPTION_NOT_FOUND",
            message=f"Transcription with ID '{transcription_id}' does not exist.",
        )
    return record


@router.get("", response_model=PaginatedTranscriptions)
async def list_transcriptions(
    q: Optional[str] = Query(default=None, max_length=200),
    language: Optional[LanguageMode] = Query(default=None),
    status_filter: Optional[TranscriptionStatus] = Query(default=None, alias="status"),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    pinned_only: bool = Query(default=False),
    sort: SortOption = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> PaginatedTranscriptions:
    """List transcriptions with full-text search, filters, sorting, and pagination."""
    repo = TranscriptionRepository(db)
    return await repo.list_paginated(
        q=q,
        language=language,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
        pinned_only=pinned_only,
        sort=sort,
        page=page,
        limit=limit,
    )


@router.post(
    "",
    response_model=TranscriptionDetail,
    status_code=status.HTTP_201_CREATED,
)
async def create_transcription(
    payload: TranscriptionCreate,
    db: AsyncSession = Depends(get_db),
) -> TranscriptionDetail:
    """Create and persist a transcription record with optional segments."""
    repo = TranscriptionRepository(db)
    record = await repo.create(payload)
    return TranscriptionDetail.model_validate(record)


@router.get("/{transcription_id}", response_model=TranscriptionDetail)
async def get_transcription(
    transcription_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> TranscriptionDetail:
    """Fetch a single transcription with its ordered timestamped segments."""
    repo = TranscriptionRepository(db)
    record = await _get_or_404(repo, transcription_id)
    return TranscriptionDetail.model_validate(record)


@router.patch("/{transcription_id}", response_model=TranscriptionDetail)
async def update_transcription(
    transcription_id: UUID,
    payload: TranscriptionUpdate,
    db: AsyncSession = Depends(get_db),
) -> TranscriptionDetail:
    """Update transcription title, text, language mode, or pinned status."""
    repo = TranscriptionRepository(db)
    record = await _get_or_404(repo, transcription_id)
    updated = await repo.update(record, payload)
    return TranscriptionDetail.model_validate(updated)


@router.post("/{transcription_id}/restore", response_model=TranscriptionDetail)
async def restore_transcription_original(
    transcription_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> TranscriptionDetail:
    """Restore edited transcription text back to original STT output."""
    repo = TranscriptionRepository(db)
    record = await _get_or_404(repo, transcription_id)
    restored = await repo.restore_original(record)
    return TranscriptionDetail.model_validate(restored)


@router.delete("/{transcription_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transcription(
    transcription_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Permanently delete a transcription and cascade its segments."""
    repo = TranscriptionRepository(db)
    record = await _get_or_404(repo, transcription_id)
    await repo.delete(record)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{transcription_id}/export")
async def export_transcription(
    transcription_id: UUID,
    format: ExportFormat = Query(default="txt"),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Export transcription in txt, md, json, or srt format."""
    repo = TranscriptionRepository(db)
    record = await _get_or_404(repo, transcription_id)
    content, media_type, filename = format_export(record, format)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii") or f"transcription.{format}"
    encoded_name = quote(filename)

    return Response(
        content=content.encode("utf-8"),
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_fallback}"; '
                f"filename*=UTF-8''{encoded_name}"
            )
        },
    )
