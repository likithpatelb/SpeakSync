import asyncio
import contextlib
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Optional, Tuple

import numpy as np

from app.core.config import Settings, get_settings
from app.services.stt_base import (
    EventCallback,
    StreamingSTTAdapter,
    TranscriptChunkEvent,
    infer_language_tag,
)

logger = logging.getLogger("vaniflow.whisper_fallback")

SAMPLE_RATE = 16_000
VAD_WINDOW_SAMPLES = 512  # 32 ms at 16 kHz
PARTIAL_INTERVAL_SECONDS = 0.75
MAX_UTTERANCE_SECONDS = 15.0


def _hinglish_prompt(language_mode: str, script_preference: str) -> Optional[str]:
    if language_mode == "hinglish":
        if script_preference == "devanagari":
            return "नमस्ते, आज की meeting में हम project update और deployment पर बात करेंगे।"
        return "नमस्ते, let's discuss the project update and schedule our next meeting. कृपया ध्यान दें।"
    if language_mode == "hi":
        return "नमस्ते, यह हिंदी में बातचीत है।"
    return None


class WhisperModelRegistry:
    """Lazy-loaded singleton holder for optional faster-whisper + Silero VAD fallback."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.model: Any = None
        self.vad_model: Any = None
        self.executor = ThreadPoolExecutor(
            max_workers=max(1, self.settings.STT_WORKER_THREADS),
            thread_name_prefix="whisper-stt",
        )
        self._loaded = False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def load_models(self) -> None:
        if self._loaded:
            return
        from faster_whisper import WhisperModel
        from silero_vad import load_silero_vad

        logger.info(
            "Loading fallback faster-whisper (%s, %s, %s) + Silero VAD (ONNX)...",
            self.settings.WHISPER_MODEL_SIZE,
            self.settings.WHISPER_DEVICE,
            self.settings.WHISPER_COMPUTE_TYPE,
        )
        self.vad_model = load_silero_vad(onnx=True)
        self.model = WhisperModel(
            self.settings.WHISPER_MODEL_SIZE,
            device=self.settings.WHISPER_DEVICE,
            compute_type=self.settings.WHISPER_COMPUTE_TYPE,
            download_root=self.settings.WHISPER_DOWNLOAD_ROOT,
        )
        self._loaded = True
        logger.info("Fallback faster-whisper + Silero VAD loaded successfully.")

    def transcribe_pcm(
        self,
        pcm_int16: bytes,
        language_mode: str,
        script_preference: str,
    ) -> Tuple[str, str, Optional[float]]:
        if not self._loaded:
            self.load_models()

        audio_f32 = (
            np.frombuffer(pcm_int16, dtype=np.int16).astype(np.float32) / 32768.0
        )
        if audio_f32.size < SAMPLE_RATE * 0.25:
            return "", "en", None

        lang_param: Optional[str] = None
        if language_mode in ("en", "hi"):
            lang_param = language_mode

        segments, info = self.model.transcribe(
            audio_f32,
            language=lang_param,
            task="transcribe",
            beam_size=2,
            no_speech_threshold=0.6,
            compression_ratio_threshold=2.4,
            log_prob_threshold=-1.0,
            condition_on_previous_text=False,
            initial_prompt=_hinglish_prompt(language_mode, script_preference),
        )
        collected = [seg.text.strip() for seg in segments if seg.text.strip()]
        text = " ".join(collected).strip()
        lang_code = getattr(info, "language", None)
        prob = getattr(info, "language_probability", None)
        return text, infer_language_tag(text, lang_code, language_mode), prob

    def shutdown(self) -> None:
        self.executor.shutdown(wait=False)


_global_registry: Optional[WhisperModelRegistry] = None


def get_whisper_registry(settings: Optional[Settings] = None) -> WhisperModelRegistry:
    global _global_registry
    if _global_registry is None:
        _global_registry = WhisperModelRegistry(settings=settings)
    return _global_registry


class FasterWhisperSTTAdapter(StreamingSTTAdapter):
    """Optional self-hosted fallback adapter using Silero VAD + faster-whisper."""

    provider_name = "faster_whisper"

    def __init__(
        self,
        registry: Optional[WhisperModelRegistry] = None,
        settings: Optional[Settings] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.registry = registry or get_whisper_registry(self.settings)
        self.model_name = f"faster-whisper-{self.settings.WHISPER_MODEL_SIZE}"

        self._on_event: Optional[EventCallback] = None
        self._language_mode = "hinglish"
        self._script_preference = "mixed"
        self._time_offset_ms = 0

        self._pcm_buffer = bytearray()
        self._vad_residual = bytearray()
        self._vad_iterator: Any = None
        self._is_speaking = False
        self._utterance_start_ms = 0
        self._total_audio_ms = 0
        self._last_partial_at = 0.0
        self._last_partial_text = ""
        self._infer_lock = asyncio.Lock()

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
        self._total_audio_ms = time_offset_ms
        self._utterance_start_ms = time_offset_ms
        self._pcm_buffer.clear()
        self._vad_residual.clear()
        self._last_partial_text = ""
        self._last_partial_at = time.monotonic()

        loop = asyncio.get_running_loop()
        if not self.registry.is_loaded:
            await loop.run_in_executor(self.registry.executor, self.registry.load_models)

        from silero_vad import VADIterator

        self._vad_iterator = VADIterator(
            self.registry.vad_model,
            threshold=0.5,
            sampling_rate=SAMPLE_RATE,
            min_silence_duration_ms=700,
            speech_pad_ms=100,
        )

    async def send_audio(self, pcm_bytes: bytes) -> None:
        self._total_audio_ms += int((len(pcm_bytes) / (SAMPLE_RATE * 2)) * 1000)
        self._vad_residual.extend(pcm_bytes)

        max_bytes = self.settings.MAX_AUDIO_BUFFER_SECONDS * SAMPLE_RATE * 2
        if len(self._pcm_buffer) + len(pcm_bytes) > max_bytes:
            await self._finalize_utterance()

        frame_bytes = VAD_WINDOW_SAMPLES * 2
        while len(self._vad_residual) >= frame_bytes:
            frame = bytes(self._vad_residual[:frame_bytes])
            del self._vad_residual[:frame_bytes]
            self._pcm_buffer.extend(frame)

            samples = np.frombuffer(frame, dtype=np.int16).astype(np.float32) / 32768.0
            vad_event = self._vad_iterator(samples, return_seconds=False)

            if vad_event and "start" in vad_event and not self._is_speaking:
                self._is_speaking = True
                self._utterance_start_ms = max(
                    self._time_offset_ms, self._total_audio_ms - 150
                )
                if self._on_event:
                    await self._on_event(TranscriptChunkEvent(kind="vad", is_speaking=True))

            elif vad_event and "end" in vad_event and self._is_speaking:
                self._is_speaking = False
                if self._on_event:
                    await self._on_event(TranscriptChunkEvent(kind="vad", is_speaking=False))
                await self._finalize_utterance()

        now = time.monotonic()
        buf_seconds = len(self._pcm_buffer) / (SAMPLE_RATE * 2)
        if buf_seconds >= MAX_UTTERANCE_SECONDS:
            await self._finalize_utterance()
        elif (
            self._is_speaking
            and buf_seconds >= 0.7
            and (now - self._last_partial_at) >= PARTIAL_INTERVAL_SECONDS
        ):
            self._last_partial_at = now
            await self._emit_partial()

    async def _emit_partial(self) -> None:
        if self._infer_lock.locked() or not self._pcm_buffer:
            return
        snapshot = bytes(self._pcm_buffer)
        async with self._infer_lock:
            loop = asyncio.get_running_loop()
            text, lang, _ = await loop.run_in_executor(
                self.registry.executor,
                self.registry.transcribe_pcm,
                snapshot,
                self._language_mode,
                self._script_preference,
            )
        if text and text != self._last_partial_text and self._on_event:
            self._last_partial_text = text
            await self._on_event(
                TranscriptChunkEvent(
                    kind="partial",
                    text=text,
                    detected_language=lang,
                    start_ms=self._utterance_start_ms,
                    end_ms=self._total_audio_ms,
                )
            )

    async def _finalize_utterance(self) -> None:
        if not self._pcm_buffer:
            return
        snapshot = bytes(self._pcm_buffer)
        self._pcm_buffer.clear()
        self._last_partial_text = ""

        async with self._infer_lock:
            loop = asyncio.get_running_loop()
            text, lang, conf = await loop.run_in_executor(
                self.registry.executor,
                self.registry.transcribe_pcm,
                snapshot,
                self._language_mode,
                self._script_preference,
            )

        if text and self._on_event:
            await self._on_event(
                TranscriptChunkEvent(
                    kind="final",
                    text=text,
                    detected_language=lang,
                    start_ms=self._utterance_start_ms,
                    end_ms=max(self._utterance_start_ms + 200, self._total_audio_ms),
                    confidence=round(float(conf), 3) if conf is not None else None,
                )
            )
        self._utterance_start_ms = self._total_audio_ms

    async def finish_turn(self, timeout_seconds: float = 2.5) -> None:
        if self._vad_residual:
            self._pcm_buffer.extend(self._vad_residual)
            self._vad_residual.clear()
        with contextlib.suppress(TimeoutError):
            async with asyncio.timeout(timeout_seconds + 5.0):
                await self._finalize_utterance()
        self._is_speaking = False

    async def close(self) -> None:
        self._pcm_buffer.clear()
        self._vad_residual.clear()
        self._vad_iterator = None
