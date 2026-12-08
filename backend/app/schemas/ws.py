from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.transcription import LanguageMode, SegmentRead

STTProvider = Literal["gemini_live", "faster_whisper"]

ControlAction = Literal[
    "control.start",
    "control.pause",
    "control.resume",
    "control.stop",
    "control.ping",
    "session.start",
    "session.pause",
    "session.resume",
    "session.stop",
]


class WSControlMessage(BaseModel):
    """Inbound JSON control message sent by the WebSocket client."""

    type: ControlAction
    language_mode: LanguageMode = "hinglish"
    title: Optional[str] = Field(default=None, max_length=255)
    auto_save: bool = True
    provider: Optional[STTProvider] = None
    hinglish_script_preference: Literal["mixed", "devanagari"] = "mixed"

    @property
    def normalized_action(self) -> str:
        if self.type.startswith("session."):
            return "control." + self.type.split(".", 1)[1]
        return self.type


class WSCompletedPayload(BaseModel):
    type: Literal["session.completed"] = "session.completed"
    transcription_id: Optional[UUID] = None
    title: str
    full_text: str
    language_mode: LanguageMode
    detected_languages: List[str]
    duration_seconds: float
    word_count: int
    model_used: str
    saved: bool
    segments: List[SegmentRead] = Field(default_factory=list)
