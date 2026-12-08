import math
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.transcription import Transcription, TranscriptionSegment
from app.schemas.transcription import (
    DashboardStats,
    LanguageBreakdownItem,
    PaginatedTranscriptions,
    SortOption,
    TranscriptionCreate,
    TranscriptionSummary,
    TranscriptionUpdate,
)


def count_words(text: str) -> int:
    """Count whitespace-delimited tokens across Latin and Devanagari scripts."""
    return len(text.split()) if text else 0


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class TranscriptionRepository:
    """Async repository for transcription CRUD, search, and dashboard aggregations."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(
        self, payload: TranscriptionCreate, workspace_key: str = "default_workspace"
    ) -> Transcription:
        detected = payload.detected_languages
        if detected is None:
            seen: list[str] = []
            for seg in payload.segments:
                if seg.detected_language and seg.detected_language not in seen:
                    seen.append(seg.detected_language)
            if not seen and payload.language_mode in ("en", "hi"):
                seen = [payload.language_mode]
            detected = seen

        record = Transcription(
            workspace_key=workspace_key,
            title=payload.title,
            full_text=payload.full_text,
            original_text=payload.full_text,
            language_mode=payload.language_mode,
            detected_languages=detected,
            duration_seconds=payload.duration_seconds,
            word_count=count_words(payload.full_text),
            status=payload.status,
            model_used=payload.model_used,
            is_pinned=payload.is_pinned,
        )

        for seg in sorted(payload.segments, key=lambda s: s.sequence_index):
            record.segments.append(
                TranscriptionSegment(
                    sequence_index=seg.sequence_index,
                    text=seg.text,
                    detected_language=seg.detected_language,
                    start_ms=seg.start_ms,
                    end_ms=seg.end_ms,
                    confidence=seg.confidence,
                )
            )

        self.session.add(record)
        await self.session.commit()
        return await self.get_by_id(record.id)  # type: ignore[return-value]

    async def get_by_id(self, transcription_id: UUID) -> Optional[Transcription]:
        stmt = (
            select(Transcription)
            .options(selectinload(Transcription.segments))
            .where(Transcription.id == transcription_id)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_paginated(
        self,
        *,
        q: Optional[str] = None,
        language: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
        pinned_only: bool = False,
        sort: SortOption = "newest",
        page: int = 1,
        limit: int = 10,
    ) -> PaginatedTranscriptions:
        filters = []

        if q and q.strip():
            query_text = q.strip()
            like_pattern = f"%{_escape_like(query_text)}%"
            filters.append(
                or_(
                    Transcription.search_vector.op("@@")(
                        func.plainto_tsquery("simple", query_text)
                    ),
                    Transcription.title.ilike(like_pattern, escape="\\"),
                    Transcription.full_text.ilike(like_pattern, escape="\\"),
                )
            )

        if language:
            filters.append(
                or_(
                    Transcription.language_mode == language,
                    Transcription.detected_languages.contains([language]),
                )
            )

        if status:
            filters.append(Transcription.status == status)

        if pinned_only:
            filters.append(Transcription.is_pinned.is_(True))

        if date_from:
            filters.append(Transcription.created_at >= date_from)

        if date_to:
            filters.append(Transcription.created_at <= date_to)

        count_stmt = select(func.count(Transcription.id))
        if filters:
            count_stmt = count_stmt.where(*filters)
        total = int((await self.session.execute(count_stmt)).scalar_one() or 0)

        stmt = select(Transcription)
        if filters:
            stmt = stmt.where(*filters)

        if sort == "oldest":
            stmt = stmt.order_by(Transcription.created_at.asc())
        elif sort == "longest":
            stmt = stmt.order_by(
                Transcription.duration_seconds.desc(),
                Transcription.created_at.desc(),
            )
        else:
            stmt = stmt.order_by(Transcription.created_at.desc())

        offset = (page - 1) * limit
        stmt = stmt.offset(offset).limit(limit)

        rows = (await self.session.execute(stmt)).scalars().all()
        total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1

        return PaginatedTranscriptions(
            items=[TranscriptionSummary.model_validate(row) for row in rows],
            total=total,
            page=page,
            limit=limit,
            total_pages=total_pages,
        )

    async def update(
        self, record: Transcription, payload: TranscriptionUpdate
    ) -> Transcription:
        if payload.title is not None:
            record.title = payload.title
        if payload.language_mode is not None:
            record.language_mode = payload.language_mode
        if payload.is_pinned is not None:
            record.is_pinned = payload.is_pinned
        if payload.full_text is not None:
            record.full_text = payload.full_text
            record.word_count = count_words(payload.full_text)
            record.status = (
                "edited"
                if payload.full_text != record.original_text
                else "completed"
            )

        await self.session.commit()
        return await self.get_by_id(record.id)  # type: ignore[return-value]

    async def restore_original(self, record: Transcription) -> Transcription:
        record.full_text = record.original_text
        record.word_count = count_words(record.original_text)
        record.status = "completed"
        await self.session.commit()
        return await self.get_by_id(record.id)  # type: ignore[return-value]

    async def delete(self, record: Transcription) -> None:
        await self.session.delete(record)
        await self.session.commit()

    async def get_dashboard_stats(self) -> DashboardStats:
        agg_stmt = select(
            func.count(Transcription.id),
            func.coalesce(func.sum(Transcription.duration_seconds), 0.0),
            func.coalesce(func.sum(Transcription.word_count), 0),
        )
        total_count, total_duration, total_words = (
            await self.session.execute(agg_stmt)
        ).one()

        total_count = int(total_count or 0)
        total_duration = float(total_duration or 0.0)
        total_words = int(total_words or 0)

        lang_stmt = (
            select(Transcription.language_mode, func.count(Transcription.id))
            .group_by(Transcription.language_mode)
            .order_by(func.count(Transcription.id).desc())
        )
        lang_rows = (await self.session.execute(lang_stmt)).all()
        breakdown: List[LanguageBreakdownItem] = []
        for mode, count in lang_rows:
            pct = round((count / total_count) * 100, 1) if total_count > 0 else 0.0
            breakdown.append(
                LanguageBreakdownItem(
                    language_mode=mode, count=int(count), percentage=pct
                )
            )

        recent_stmt = (
            select(Transcription)
            .order_by(Transcription.created_at.desc())
            .limit(5)
        )
        recent_rows = (await self.session.execute(recent_stmt)).scalars().all()

        return DashboardStats(
            total_transcriptions=total_count,
            total_duration_seconds=round(total_duration, 2),
            total_words=total_words,
            language_breakdown=breakdown,
            recent_transcriptions=[
                TranscriptionSummary.model_validate(row) for row in recent_rows
            ],
        )
