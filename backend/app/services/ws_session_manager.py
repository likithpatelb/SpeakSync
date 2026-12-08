import contextlib
import logging
from datetime import datetime, timezone
from typing import Any, Callable, List, Optional
from uuid import uuid4

from fastapi import WebSocket
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import AsyncSessionLocal
from app.core.exceptions import AppException
from app.repositories.transcription_repo import TranscriptionRepository, count_words
from app.schemas.transcription import SegmentCreate, TranscriptionCreate, TranscriptionDetail
from app.schemas.ws import WSControlMessage
from app.services.gemini_live_stt import GeminiLiveSTTAdapter
from app.services.stt_base import (
    StreamingSTTAdapter,
    TranscriptChunkEvent,
    merge_transcript_fragments,
)
from app.services.whisper_fallback_stt import FasterWhisperSTTAdapter

logger = logging.getLogger("vaniflow.ws_session")

MAX_PCM_FRAME_BYTES = 65_536
BYTES_PER_SECOND_16K_PCM = 32_000


def create_stt_adapter(
    provider: str,
    settings: Settings,
) -> StreamingSTTAdapter:
    """Instantiate the requested streaming STT adapter."""
    if provider == "faster_whisper":
        return FasterWhisperSTTAdapter(settings=settings)
    return GeminiLiveSTTAdapter(settings=settings)


class WSSessionManager:
    """Manages one WebSocket transcription lifecycle: start, pause, resume, stop, and save."""

    def __init__(
        self,
        websocket: WebSocket,
        *,
        settings: Optional[Settings] = None,
        db_session_factory: Callable[[], Any] = AsyncSessionLocal,
        adapter_factory: Optional[
            Callable[[str, Settings], StreamingSTTAdapter]
        ] = None,
    ) -> None:
        self.ws = websocket
        self.settings = settings or get_settings()
        self.db_session_factory = db_session_factory
        self.adapter_factory = adapter_factory or create_stt_adapter

        self.session_id = str(uuid4())
        self.state: str = "idle"  # idle | recording | paused | stopped
        self.language_mode: str = "hinglish"
        self.script_preference: str = "mixed"
        self.provider: str = self.settings.STT_PROVIDER
        self.title: str = ""

        self.adapter: Optional[StreamingSTTAdapter] = None
        self.segments: List[SegmentCreate] = []
        self.detected_languages: List[str] = []
        self.full_text: str = ""
        self.total_audio_bytes: int = 0
        self._send_ws_lock = None

    async def send_json(self, payload: dict) -> None:
        with contextlib.suppress(Exception):
            await self.ws.send_json(payload)

    async def send_error(
        self, code: str, message: str, recoverable: bool = True
    ) -> None:
        await self.send_json(
            {
                "type": "error",
                "code": code,
                "message": message,
                "recoverable": recoverable,
            }
        )

    async def _on_stt_event(self, event: TranscriptChunkEvent) -> None:
        if event.kind == "vad":
            await self.send_json(
                {
                    "type": "vad.status",
                    "is_speaking": bool(event.is_speaking),
                }
            )
            return

        if event.kind == "partial":
            await self.send_json(
                {
                    "type": "transcript.partial",
                    "segment_id": len(self.segments),
                    "text": event.text,
                    "detected_language": event.detected_language,
                    "start_ms": event.start_ms,
                    "end_ms": event.end_ms,
                }
            )
            return

        if event.kind == "final":
            cleaned = event.text.strip()
            if not cleaned:
                return
            if self.segments and self.segments[-1].text == cleaned:
                return

            seq = len(self.segments)
            lang = event.detected_language
            if lang and lang not in self.detected_languages:
                self.detected_languages.append(lang)

            segment = SegmentCreate(
                sequence_index=seq,
                text=cleaned,
                detected_language=lang,
                start_ms=max(0, event.start_ms),
                end_ms=max(max(0, event.start_ms), event.end_ms),
                confidence=event.confidence,
            )
            self.segments.append(segment)
            self.full_text = merge_transcript_fragments(self.full_text, cleaned)

            await self.send_json(
                {
                    "type": "transcript.final",
                    "segment_id": seq,
                    "text": segment.text,
                    "detected_language": segment.detected_language,
                    "start_ms": segment.start_ms,
                    "end_ms": segment.end_ms,
                    "confidence": segment.confidence,
                }
            )

    def _current_elapsed_ms(self) -> int:
        return int((self.total_audio_bytes / BYTES_PER_SECOND_16K_PCM) * 1000)

    def _default_title(self) -> str:
        stamp = datetime.now(timezone.utc).strftime("%b %d, %H:%M UTC")
        return f"Live Session - {stamp}"

    async def handle_control(self, msg: WSControlMessage) -> bool:
        """Process a validated control message. Returns False when session stops."""
        action = msg.normalized_action

        if action == "control.ping":
            await self.send_json({"type": "pong"})
            return True

        if action == "control.start":
            if self.state in ("recording", "paused"):
                await self.send_error(
                    "INVALID_STATE",
                    f"Cannot start session while in '{self.state}' state.",
                )
                return True

            self.language_mode = msg.language_mode
            self.script_preference = msg.hinglish_script_preference
            self.provider = msg.provider or self.settings.STT_PROVIDER
            self.title = (msg.title or "").strip() or self._default_title()
            self.segments = []
            self.detected_languages = []
            self.full_text = ""
            self.total_audio_bytes = 0

            try:
                self.adapter = self.adapter_factory(self.provider, self.settings)
                await self.adapter.start(
                    language_mode=self.language_mode,
                    script_preference=self.script_preference,
                    on_event=self._on_stt_event,
                    time_offset_ms=0,
                )
            except AppException as exc:
                self.adapter = None
                await self.send_error(exc.code, exc.message, recoverable=True)
                return True
            except Exception as exc:
                self.adapter = None
                logger.exception("Failed to start STT adapter")
                await self.send_error(
                    "STT_INIT_FAILED",
                    f"Could not start speech recognition: {exc}",
                    recoverable=True,
                )
                return True

            self.state = "recording"
            await self.send_json(
                {
                    "type": "session.started",
                    "session_id": self.session_id,
                    "language_mode": self.language_mode,
                    "provider": self.adapter.provider_name,
                    "model": self.adapter.model_name,
                }
            )
            return True

        if action == "control.pause":
            if self.state != "recording":
                await self.send_error(
                    "INVALID_STATE",
                    "Can only pause an active recording session.",
                )
                return True

            if self.adapter is not None:
                await self.adapter.finish_turn(timeout_seconds=2.0)
                await self.adapter.close()
                self.adapter = None

            self.state = "paused"
            await self.send_json({"type": "session.paused"})
            return True

        if action == "control.resume":
            if self.state != "paused":
                await self.send_error(
                    "INVALID_STATE",
                    "Can only resume a paused session.",
                )
                return True

            try:
                self.adapter = self.adapter_factory(self.provider, self.settings)
                await self.adapter.start(
                    language_mode=self.language_mode,
                    script_preference=self.script_preference,
                    on_event=self._on_stt_event,
                    time_offset_ms=self._current_elapsed_ms(),
                )
            except AppException as exc:
                self.adapter = None
                await self.send_error(exc.code, exc.message, recoverable=True)
                return True
            except Exception as exc:
                self.adapter = None
                await self.send_error(
                    "STT_RESUME_FAILED",
                    f"Could not resume speech recognition: {exc}",
                    recoverable=True,
                )
                return True

            self.state = "recording"
            await self.send_json({"type": "session.resumed"})
            return True

        if action == "control.stop":
            if self.state == "idle":
                await self.send_error(
                    "INVALID_STATE",
                    "No active session to stop.",
                )
                return True

            if msg.title and msg.title.strip():
                self.title = msg.title.strip()

            if self.adapter is not None:
                await self.adapter.finish_turn(timeout_seconds=2.5)
                await self.adapter.close()
                self.adapter = None

            self.state = "stopped"
            await self._finalize_and_persist(auto_save=msg.auto_save)
            return False

        return True

    async def handle_audio_frame(self, data: bytes) -> None:
        """Validate and forward a 16 kHz mono Int16 PCM binary frame."""
        if self.state == "paused":
            return
        if self.state != "recording" or self.adapter is None:
            await self.send_error(
                "NOT_RECORDING",
                "Send control.start before streaming audio frames.",
            )
            return

        if not data:
            await self.send_error(
                "INVALID_AUDIO_FRAME", "Audio frame cannot be empty."
            )
            return
        if len(data) > MAX_PCM_FRAME_BYTES:
            await self.send_error(
                "INVALID_AUDIO_FRAME",
                f"Audio frame exceeds maximum size ({MAX_PCM_FRAME_BYTES} bytes).",
            )
            return
        if len(data) % 2 != 0:
            await self.send_error(
                "INVALID_AUDIO_FRAME",
                "PCM16 audio frame byte length must be even.",
            )
            return

        self.total_audio_bytes += len(data)
        try:
            await self.adapter.send_audio(data)
        except Exception as exc:
            logger.warning("Failed sending audio frame to STT adapter: %s", exc)
            await self.send_error(
                "STT_STREAM_ERROR",
                f"Audio streaming failed: {exc}",
                recoverable=True,
            )

    async def _finalize_and_persist(self, *, auto_save: bool) -> None:
        duration_seconds = round(
            self.total_audio_bytes / BYTES_PER_SECOND_16K_PCM, 2
        )
        text = self.full_text.strip()
        model_label = (
            self.settings.GEMINI_LIVE_MODEL
            if self.provider == "gemini_live"
            else f"faster-whisper-{self.settings.WHISPER_MODEL_SIZE}"
        )

        saved_detail: Optional[TranscriptionDetail] = None
        if auto_save and text:
            payload = TranscriptionCreate(
                title=self.title or self._default_title(),
                full_text=text,
                language_mode=self.language_mode,  # type: ignore[arg-type]
                detected_languages=self.detected_languages,
                duration_seconds=duration_seconds,
                model_used=model_label,
                status="completed",
                segments=self.segments,
            )
            try:
                async with self.db_session_factory() as db:
                    assert isinstance(db, AsyncSession)
                    repo = TranscriptionRepository(db)
                    record = await repo.create(payload)
                    saved_detail = TranscriptionDetail.model_validate(record)
            except Exception as exc:
                logger.exception("Failed persisting transcription record")
                await self.send_error(
                    "DB_PERSIST_ERROR",
                    f"Transcription finished but database save failed: {exc}",
                    recoverable=True,
                )

        if saved_detail is not None:
            await self.send_json(
                {
                    "type": "session.completed",
                    "transcription_id": str(saved_detail.id),
                    "title": saved_detail.title,
                    "full_text": saved_detail.full_text,
                    "language_mode": saved_detail.language_mode,
                    "detected_languages": saved_detail.detected_languages,
                    "duration_seconds": saved_detail.duration_seconds,
                    "word_count": saved_detail.word_count,
                    "model_used": saved_detail.model_used,
                    "saved": True,
                    "segments": [
                        seg.model_dump(mode="json") for seg in saved_detail.segments
                    ],
                }
            )
        else:
            await self.send_json(
                {
                    "type": "session.completed",
                    "transcription_id": None,
                    "title": self.title or self._default_title(),
                    "full_text": text,
                    "language_mode": self.language_mode,
                    "detected_languages": self.detected_languages,
                    "duration_seconds": duration_seconds,
                    "word_count": count_words(text),
                    "model_used": model_label,
                    "saved": False,
                    "segments": [seg.model_dump(mode="json") for seg in self.segments],
                }
            )

    async def cleanup(self) -> None:
        if self.adapter is not None:
            with contextlib.suppress(Exception):
                await self.adapter.close()
            self.adapter = None
