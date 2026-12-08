import re
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Awaitable, Callable, Literal, Optional

LanguageModeLiteral = Literal["hinglish", "auto", "en", "hi"]


@dataclass(slots=True)
class TranscriptChunkEvent:
    """Normalized partial or final transcription event emitted by any STT adapter."""

    kind: Literal["partial", "final", "vad"]
    text: str = ""
    detected_language: Optional[str] = None
    start_ms: int = 0
    end_ms: int = 0
    confidence: Optional[float] = None
    is_speaking: Optional[bool] = None


EventCallback = Callable[[TranscriptChunkEvent], Awaitable[None]]


_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_RE = re.compile(r"[A-Za-z]")


def infer_language_tag(
    text: str,
    explicit_code: Optional[str] = None,
    language_mode: str = "hinglish",
) -> str:
    """Normalize BCP-47/ISO language code and detect Devanagari/Latin mix."""
    has_hi = bool(_DEVANAGARI_RE.search(text))
    has_en = bool(_LATIN_RE.search(text))

    if has_hi:
        return "hi"
    if has_en and not explicit_code:
        return "en"

    if explicit_code:
        short = explicit_code.split("-")[0].lower().strip()
        if short:
            return short

    return "hi" if language_mode == "hi" else "en"


def merge_transcript_fragments(existing: str, incoming: str) -> str:
    """Merge streaming transcription fragments without duplicating overlapping prefixes."""
    prev = existing.strip()
    nxt = incoming.strip()
    if not nxt:
        return prev
    if not prev:
        return nxt

    # Cumulative replacement: incoming already contains the full previous phrase
    if nxt.startswith(prev):
        return nxt

    # Incoming is already wholly present at the end of existing text
    if prev.endswith(nxt):
        return prev

    # Word-level overlap deduplication at boundary (e.g. "let us" + "us start")
    prev_words = prev.split()
    next_words = nxt.split()
    max_overlap = min(len(prev_words), len(next_words), 6)
    for k in range(max_overlap, 0, -1):
        if [w.lower() for w in prev_words[-k:]] == [w.lower() for w in next_words[:k]]:
            remainder = " ".join(next_words[k:])
            return f"{prev} {remainder}".strip() if remainder else prev

    # Avoid extra space before punctuation
    if nxt[0] in ".,!?;:।":
        return f"{prev}{nxt}"

    return f"{prev} {nxt}"


class StreamingSTTAdapter(ABC):
    """Provider-agnostic interface for streaming speech-to-text adapters."""

    provider_name: str
    model_name: str

    @abstractmethod
    async def start(
        self,
        *,
        language_mode: str,
        script_preference: str,
        on_event: EventCallback,
        time_offset_ms: int = 0,
    ) -> None:
        """Initialize upstream stream / buffers for an active recording span."""

    @abstractmethod
    async def send_audio(self, pcm_bytes: bytes) -> None:
        """Feed 16 kHz mono 16-bit signed little-endian PCM bytes."""

    @abstractmethod
    async def finish_turn(self, timeout_seconds: float = 2.5) -> None:
        """Signal end of current speech span (pause or stop) and flush pending transcripts."""

    @abstractmethod
    async def close(self) -> None:
        """Release all upstream connections and background tasks."""
