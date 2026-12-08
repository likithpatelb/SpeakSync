from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LanguageMode = Literal["hinglish", "auto", "en", "hi"]
TranscriptionStatus = Literal["completed", "edited", "draft"]
SortOption = Literal["newest", "oldest", "longest"]
ExportFormat = Literal["txt", "md", "json", "srt"]


class SegmentBase(BaseModel):
    sequence_index: int = Field(ge=0)
    text: str = Field(min_length=1, max_length=10000)
    detected_language: Optional[str] = Field(default=None, max_length=16)
    start_ms: int = Field(default=0, ge=0)
    end_ms: int = Field(default=0, ge=0)
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)

    @field_validator("text")
    @classmethod
    def strip_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Segment text cannot be blank.")
        return cleaned

    @model_validator(mode="after")
    def validate_timestamps(self) -> "SegmentBase":
        if self.end_ms < self.start_ms:
            raise ValueError("end_ms must be greater than or equal to start_ms.")
        return self


class SegmentCreate(SegmentBase):
    pass


class SegmentRead(SegmentBase):
    id: UUID
    transcription_id: UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TranscriptionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    full_text: str = Field(min_length=1)
    language_mode: LanguageMode = "hinglish"
    detected_languages: Optional[List[str]] = None
    duration_seconds: float = Field(default=0.0, ge=0.0)
    model_used: str = Field(default="faster-whisper-small", min_length=1, max_length=64)
    status: TranscriptionStatus = "completed"
    is_pinned: bool = False
    segments: List[SegmentCreate] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be blank.")
        return cleaned

    @field_validator("full_text")
    @classmethod
    def validate_full_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Transcription text cannot be blank.")
        return cleaned


class TranscriptionUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    full_text: Optional[str] = Field(default=None, min_length=1)
    language_mode: Optional[LanguageMode] = None
    is_pinned: Optional[bool] = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be blank.")
        return cleaned

    @field_validator("full_text")
    @classmethod
    def validate_full_text(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Transcription text cannot be blank.")
        return cleaned

    @model_validator(mode="after")
    def ensure_any_field(self) -> "TranscriptionUpdate":
        if (
            self.title is None
            and self.full_text is None
            and self.language_mode is None
            and self.is_pinned is None
        ):
            raise ValueError("At least one field must be provided for update.")
        return self


class TranscriptionSummary(BaseModel):
    id: UUID
    title: str
    full_text: str
    language_mode: str
    detected_languages: List[str]
    duration_seconds: float
    word_count: int
    status: str
    model_used: str
    is_pinned: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TranscriptionDetail(TranscriptionSummary):
    original_text: str
    segments: List[SegmentRead] = Field(default_factory=list)


class PaginatedTranscriptions(BaseModel):
    items: List[TranscriptionSummary]
    total: int
    page: int
    limit: int
    total_pages: int


class LanguageBreakdownItem(BaseModel):
    language_mode: str
    count: int
    percentage: float


class DashboardStats(BaseModel):
    total_transcriptions: int
    total_duration_seconds: float
    total_words: int
    language_breakdown: List[LanguageBreakdownItem]
    recent_transcriptions: List[TranscriptionSummary]
