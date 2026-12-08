import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    Computed,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Transcription(Base):
    """Master transcription record storing editable text, metadata, and search index."""

    __tablename__ = "transcriptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    workspace_key: Mapped[str] = mapped_column(
        String(64), nullable=False, default="default_workspace", index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    full_text: Mapped[str] = mapped_column(Text, nullable=False)
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    language_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="hinglish"
    )
    detected_languages: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    duration_seconds: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0
    )
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="completed"
    )
    model_used: Mapped[str] = mapped_column(
        String(64), nullable=False, default="faster-whisper-small"
    )
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # PostgreSQL generated column using 'simple' dictionary to support Hindi & English tokens
    search_vector: Mapped[Optional[str]] = mapped_column(
        TSVECTOR,
        Computed(
            "to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(full_text, ''))",
            persisted=True,
        ),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    segments: Mapped[List["TranscriptionSegment"]] = relationship(
        "TranscriptionSegment",
        back_populates="transcription",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="TranscriptionSegment.sequence_index",
    )

    __table_args__ = (
        Index("ix_transcriptions_created_at_desc", created_at.desc()),
        Index("ix_transcriptions_language_mode", "language_mode"),
        Index("ix_transcriptions_status", "status"),
        Index("ix_transcriptions_is_pinned", "is_pinned"),
        Index(
            "ix_transcriptions_search_vector",
            "search_vector",
            postgresql_using="gin",
        ),
    )


class TranscriptionSegment(Base):
    """Granular timestamped speech segment belonging to a transcription."""

    __tablename__ = "transcription_segments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    transcription_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("transcriptions.id", ondelete="CASCADE"),
        nullable=False,
    )
    sequence_index: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    detected_language: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    start_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    end_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    transcription: Mapped["Transcription"] = relationship(
        "Transcription", back_populates="segments"
    )

    __table_args__ = (
        Index(
            "ix_transcription_segments_tid_seq",
            "transcription_id",
            "sequence_index",
        ),
    )
