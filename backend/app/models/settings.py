import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class UserSettings(Base):
    """Persisted workspace preferences for speech recognition and UI behavior."""

    __tablename__ = "user_settings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    workspace_key: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, default="default_workspace"
    )
    default_language_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="hinglish"
    )
    preferred_model: Mapped[str] = mapped_column(
        String(32), nullable=False, default="small"
    )
    hinglish_script_preference: Mapped[str] = mapped_column(
        String(32), nullable=False, default="mixed"
    )
    auto_save_on_stop: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    vad_sensitivity: Mapped[str] = mapped_column(
        String(16), nullable=False, default="medium"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
