import asyncio
import contextlib
import logging
from typing import Any, Callable, Optional

from google import genai
from google.genai import types

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.services.stt_base import (
    EventCallback,
    StreamingSTTAdapter,
    TranscriptChunkEvent,
    infer_language_tag,
    merge_transcript_fragments,
)

logger = logging.getLogger("vaniflow.gemini_live")

BYTES_PER_SECOND_16K_PCM = 32_000


def build_transcription_config(language_mode: str) -> types.AudioTranscriptionConfig:
    """Map VaniFlow language mode to Gemini Live AudioTranscriptionConfig."""
    if language_mode == "en":
        return types.AudioTranscriptionConfig(language_codes=["en-IN", "en-US"])
    if language_mode == "hi":
        return types.AudioTranscriptionConfig(language_codes=["hi-IN"])
    if language_mode == "hinglish":
        return types.AudioTranscriptionConfig(language_codes=["hi-IN", "en-IN"])
    # 'auto': omit language_codes so Gemini performs automatic language detection
    return types.AudioTranscriptionConfig()


def build_system_instruction(language_mode: str, script_preference: str) -> str:
    """Guide Gemini Live to transcribe faithfully without translating or chattering."""
    base = (
        "You are a passive multilingual speech transcription listener. "
        "Preserve the exact spoken words and original language without translating."
    )
    if language_mode == "hinglish":
        if script_preference == "devanagari":
            return (
                f"{base} The speaker mixes Hindi and English (Hinglish). "
                "Prefer Devanagari for Hindi words and natural script for English technical terms."
            )
        return (
            f"{base} The speaker mixes Hindi and English (Hinglish). "
            "Transcribe Hindi in Devanagari and English words in Latin script naturally."
        )
    if language_mode == "hi":
        return f"{base} The speaker is speaking Hindi; transcribe in Devanagari script."
    if language_mode == "en":
        return f"{base} The speaker is speaking English."
    return f"{base} Automatically detect Hindi, English, or mixed speech."


class GeminiLiveSTTAdapter(StreamingSTTAdapter):
    """Primary real-time STT adapter backed by Google Gemini Live API (bidiGenerateContent)."""

    provider_name = "gemini_live"

    def __init__(
        self,
        settings: Optional[Settings] = None,
        client_factory: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.model_name = self.settings.GEMINI_LIVE_MODEL
        self._client_factory = client_factory

        self._client: Any = None
        self._connect_cm: Any = None
        self._session: Any = None
        self._recv_task: Optional[asyncio.Task] = None
        self._on_event: Optional[EventCallback] = None

        self._language_mode = "hinglish"
        self._script_preference = "mixed"
        self._time_offset_ms = 0
        self._bytes_sent = 0
        self._closed = False

        self._active_text = ""
        self._active_start_ms = 0
        self._active_lang: Optional[str] = None
        self._last_emitted_partial = ""
        self._turn_done_event = asyncio.Event()
        self._send_lock = asyncio.Lock()

    def _current_audio_ms(self) -> int:
        return self._time_offset_ms + int(
            (self._bytes_sent / BYTES_PER_SECOND_16K_PCM) * 1000
        )

    def _create_client(self) -> Any:
        if self._client_factory is not None:
            return self._client_factory()
        if not self.settings.GEMINI_API_KEY:
            raise AppException(
                code="GEMINI_NOT_CONFIGURED",
                message="GEMINI_API_KEY is not configured on the backend.",
                status_code=503,
            )
        return genai.Client(
            api_key=self.settings.GEMINI_API_KEY,
            http_options={"api_version": self.settings.GEMINI_API_VERSION},
        )

    async def start(
        self,
        *,
        language_mode: str,
        script_preference: str,
        on_event: EventCallback,
        time_offset_ms: int = 0,
    ) -> None:
        self._language_mode = language_mode
        self._script_preference = script_preference
        self._on_event = on_event
        self._time_offset_ms = time_offset_ms
        self._bytes_sent = 0
        self._closed = False

        self._active_text = ""
        self._active_start_ms = time_offset_ms
        self._active_lang = None
        self._last_emitted_partial = ""
        self._turn_done_event = asyncio.Event()

        self._client = self._create_client()
        config = types.LiveConnectConfig(
            response_modalities=["AUDIO"],
            input_audio_transcription=build_transcription_config(language_mode),
            realtime_input_config=types.RealtimeInputConfig(
                automatic_activity_detection=types.AutomaticActivityDetection(
                    disabled=False
                )
            ),
            system_instruction=build_system_instruction(
                language_mode, script_preference
            ),
        )

        try:
            async with asyncio.timeout(self.settings.GEMINI_CONNECT_TIMEOUT_SECONDS):
                self._connect_cm = self._client.aio.live.connect(
                    model=self.model_name,
                    config=config,
                )
                self._session = await self._connect_cm.__aenter__()
        except TimeoutError as exc:
            raise AppException(
                code="GEMINI_CONNECT_TIMEOUT",
                message="Timed out connecting to Gemini Live API.",
                status_code=504,
            ) from exc
        except AppException:
            raise
        except Exception as exc:
            logger.exception("Failed to connect to Gemini Live (%s)", self.model_name)
            raise AppException(
                code="GEMINI_CONNECT_ERROR",
                message=f"Failed to connect to Gemini Live API: {exc}",
                status_code=502,
            ) from exc

        self._recv_task = asyncio.create_task(
            self._receive_loop(), name="gemini-live-receive"
        )
        logger.info(
            "Gemini Live session started (model=%s, lang=%s)",
            self.model_name,
            language_mode,
        )

    async def send_audio(self, pcm_bytes: bytes) -> None:
        if self._session is None or self._closed:
            return
        async with self._send_lock:
            self._bytes_sent += len(pcm_bytes)
            await self._session.send_realtime_input(
                audio=types.Blob(data=pcm_bytes, mime_type="audio/pcm;rate=16000")
            )

    async def _commit_active_segment(self) -> None:
        text = self._active_text.strip()
        if not text:
            return
        end_ms = max(self._active_start_ms + 200, self._current_audio_ms())
        lang = infer_language_tag(text, self._active_lang, self._language_mode)
        event = TranscriptChunkEvent(
            kind="final",
            text=text,
            detected_language=lang,
            start_ms=self._active_start_ms,
            end_ms=end_ms,
            confidence=None,
        )
        self._active_text = ""
        self._last_emitted_partial = ""
        self._active_lang = None
        self._active_start_ms = end_ms
        if self._on_event is not None:
            await self._on_event(event)

    async def _emit_partial(self, text: str, explicit_lang: Optional[str]) -> None:
        cleaned = text.strip()
        if not cleaned or cleaned == self._last_emitted_partial:
            return
        self._last_emitted_partial = cleaned
        lang = infer_language_tag(cleaned, explicit_lang, self._language_mode)
        if self._on_event is not None:
            await self._on_event(
                TranscriptChunkEvent(
                    kind="partial",
                    text=cleaned,
                    detected_language=lang,
                    start_ms=self._active_start_ms,
                    end_ms=self._current_audio_ms(),
                )
            )

    async def _handle_server_content(self, sc: Any) -> None:
        interim = getattr(sc, "interim_input_transcription", None)
        if interim and getattr(interim, "text", None):
            if not self._active_text:
                self._active_start_ms = max(
                    self._active_start_ms, self._current_audio_ms() - 500
                )
            merged = merge_transcript_fragments(self._active_text, interim.text)
            if merged != self._active_text:
                self._active_text = merged
                self._active_lang = (
                    getattr(interim, "language_code", None) or self._active_lang
                )
                await self._emit_partial(self._active_text, self._active_lang)

        inp = getattr(sc, "input_transcription", None)
        if inp and getattr(inp, "text", None):
            if not self._active_text:
                self._active_start_ms = max(0, self._current_audio_ms() - 500)
            self._active_text = merge_transcript_fragments(self._active_text, inp.text)
            self._active_lang = (
                getattr(inp, "language_code", None) or self._active_lang
            )

            if getattr(inp, "finished", False):
                await self._commit_active_segment()
                self._turn_done_event.set()
            else:
                await self._emit_partial(self._active_text, self._active_lang)

        if getattr(sc, "turn_complete", False) or getattr(
            sc, "generation_complete", False
        ):
            if self._active_text.strip():
                await self._commit_active_segment()
            self._turn_done_event.set()

    async def _receive_loop(self) -> None:
        try:
            async for response in self._session.receive():
                if self._closed:
                    break
                sc = getattr(response, "server_content", None)
                if sc is not None:
                    await self._handle_server_content(sc)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            if not self._closed:
                logger.warning("Gemini Live receive stream ended: %s", exc)
        finally:
            with contextlib.suppress(Exception):
                await self._commit_active_segment()
            self._turn_done_event.set()

    async def finish_turn(self, timeout_seconds: float = 2.5) -> None:
        if self._session is not None and not self._closed:
            async with self._send_lock:
                with contextlib.suppress(Exception):
                    await self._session.send_realtime_input(audio_stream_end=True)

            with contextlib.suppress(TimeoutError):
                async with asyncio.timeout(timeout_seconds):
                    await self._turn_done_event.wait()

        await self._commit_active_segment()
        await self.close()

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        if self._recv_task is not None and not self._recv_task.done():
            self._recv_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await self._recv_task
        self._recv_task = None

        if self._connect_cm is not None:
            with contextlib.suppress(Exception):
                await self._connect_cm.__aexit__(None, None, None)
            self._connect_cm = None
        self._session = None
