from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.transcription import LanguageMode

ModelSize = Literal["base", "small", "medium"]
ScriptPreference = Literal["mixed", "devanagari"]
VadSensitivity = Literal["low", "medium", "high"]


class UserSettingsRead(BaseModel):
    id: UUID
    workspace_key: str
    default_language_mode: LanguageMode
    preferred_model: ModelSize
    hinglish_script_preference: ScriptPreference
    auto_save_on_stop: bool
    vad_sensitivity: VadSensitivity
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserSettingsUpdate(BaseModel):
    default_language_mode: Optional[LanguageMode] = None
    preferred_model: Optional[ModelSize] = None
    hinglish_script_preference: Optional[ScriptPreference] = None
    auto_save_on_stop: Optional[bool] = None
    vad_sensitivity: Optional[VadSensitivity] = None
