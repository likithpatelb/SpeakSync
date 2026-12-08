import asyncio
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import Settings
from app.main import app
from app.services.gemini_live_stt import GeminiLiveSTTAdapter
from app.services.stt_base import (
    EventCallback,
    StreamingSTTAdapter,
    TranscriptChunkEvent,
    infer_language_tag,
    merge_transcript_fragments,
)
from app.services.ws_session_manager import WSSessionManager
from tests.conftest import TEST_DATABASE_URL


def test_merge_transcript_fragments_and_language_inference():
    assert merge_transcript_fragments("", "Hello") == "Hello"
    assert merge_transcript_fragments("Hello", "Hello world") == "Hello world"
    assert merge_transcript_fragments("Let us start", "start the meeting") == "Let us start the meeting"
    assert merge_transcript_fragments("आज की meeting", "meeting ready है।") == "आज की meeting ready है।"
    assert merge_transcript_fragments("Hello world", "world") == "Hello world"
    assert merge_transcript_fragments("Good morning", "!") == "Good morning!"

    assert infer_language_tag("Hello everyone", None, "en") == "en"
    assert infer_language_tag("आज बैठक चार बजे है", None, "hi") == "hi"
    assert infer_language_tag("आज का meeting 4 PM को है", "en-IN", "hinglish") == "hi"


class _FakeGeminiLiveSession:
    def __init__(self, responses: list):
        self._responses = responses
        self.sent_audio: list[bytes] = []
        self.stream_ended = False

    async def send_realtime_input(self, **kwargs):
        if "audio" in kwargs and kwargs["audio"] is not None:
            self.sent_audio.append(kwargs["audio"].data)
        if kwargs.get("audio_stream_end"):
            self.stream_ended = True

    async def receive(self):
        for item in self._responses:
            await asyncio.sleep(0.01)
            yield item


class _FakeConnectCM:
    def __init__(self, session):
        self._session = session

    async def __aenter__(self):
        return self._session

    async def __aexit__(self, exc_type, exc, tb):
        return False


def _make_fake_gemini_client(responses: list):
    fake_session = _FakeGeminiLiveSession(responses)
    client = SimpleNamespace(
        aio=SimpleNamespace(
            live=SimpleNamespace(
                connect=lambda **kwargs: _FakeConnectCM(fake_session)
            )
        )
    )
    return client, fake_session


@pytest.mark.asyncio
async def test_gemini_live_adapter_mock_stream():
    responses = [
        SimpleNamespace(
            server_content=SimpleNamespace(
                interim_input_transcription=SimpleNamespace(
                    text="आज का meeting", language_code="hi-IN"
                ),
                input_transcription=None,
                turn_complete=False,
                generation_complete=False,
            )
        ),
        SimpleNamespace(
            server_content=SimpleNamespace(
                interim_input_transcription=None,
                input_transcription=SimpleNamespace(
                    text="आज का meeting चार बजे है।",
                    language_code="hi-IN",
                    finished=True,
                ),
                turn_complete=True,
                generation_complete=False,
            )
        ),
    ]
    fake_client, fake_session = _make_fake_gemini_client(responses)
    settings = Settings(GEMINI_API_KEY="test-only-key", STT_PROVIDER="gemini_live")
    adapter = GeminiLiveSTTAdapter(
        settings=settings, client_factory=lambda: fake_client
    )

    events: list[TranscriptChunkEvent] = []

    async def on_event(evt: TranscriptChunkEvent) -> None:
        events.append(evt)

    await adapter.start(
        language_mode="hinglish",
        script_preference="mixed",
        on_event=on_event,
        time_offset_ms=0,
    )
    await adapter.send_audio(b"\x00\x01" * 1600)  # 100ms at 16kHz
    await asyncio.sleep(0.08)
    await adapter.finish_turn(timeout_seconds=1.0)

    assert len(fake_session.sent_audio) == 1
    assert fake_session.stream_ended is True
    assert any(e.kind == "partial" and "आज का meeting" in e.text for e in events)
    finals = [e for e in events if e.kind == "final"]
    assert len(finals) == 1
    assert finals[0].text == "आज का meeting चार बजे है।"
    assert finals[0].detected_language == "hi"


class _FakeStreamingAdapter(StreamingSTTAdapter):
    provider_name = "gemini_live"
    model_name = "gemini-3.8-live"

    def __init__(self, phrases: list[tuple[str, str]]):
        self._phrases = phrases
        self._on_event: EventCallback | None = None
        self._time_offset_ms = 0
        self._bytes = 0
        self._turn_idx = 0

    async def start(
        self,
        *,
        language_mode: str,
        script_preference: str,
        on_event: EventCallback,
        time_offset_ms: int = 0,
    ) -> None:
        self._on_event = on_event
        self._time_offset_ms = time_offset_ms
        self._bytes = 0

    async def send_audio(self, pcm_bytes: bytes) -> None:
        self._bytes += len(pcm_bytes)
        if self._on_event and self._phrases:
            text, lang = self._phrases[0]
            await self._on_event(
                TranscriptChunkEvent(
                    kind="partial",
                    text=text[: max(4, len(text) // 2)],
                    detected_language=lang,
                    start_ms=self._time_offset_ms,
                    end_ms=self._time_offset_ms + 500,
                )
            )

    async def finish_turn(self, timeout_seconds: float = 2.5) -> None:
        if self._on_event and self._phrases:
            text, lang = self._phrases.pop(0)
            end_ms = self._time_offset_ms + max(300, int((self._bytes / 32000) * 1000))
            await self._on_event(
                TranscriptChunkEvent(
                    kind="final",
                    text=text,
                    detected_language=lang,
                    start_ms=self._time_offset_ms,
                    end_ms=end_ms,
                    confidence=0.95,
                )
            )

    async def close(self) -> None:
        return None


class _FakeWebSocket:
    def __init__(self):
        self.sent: list[dict] = []

    async def send_json(self, payload: dict) -> None:
        self.sent.append(payload)


@pytest.mark.asyncio
async def test_ws_session_pause_resume_stop_and_db_persistence(test_engine, client):
    session_factory = async_sessionmaker(
        bind=test_engine, class_=AsyncSession, expire_on_commit=False
    )
    phrases = [
        ("नमस्ते team, let's start the standup.", "hi"),
        ("Backend WebSocket engine is ready.", "en"),
    ]
    fake_ws = _FakeWebSocket()
    settings = Settings(GEMINI_API_KEY="test-key", STT_PROVIDER="gemini_live")

    manager = WSSessionManager(
        fake_ws,  # type: ignore[arg-type]
        settings=settings,
        db_session_factory=session_factory,
        adapter_factory=lambda provider, s: _FakeStreamingAdapter(phrases),
    )

    from app.schemas.ws import WSControlMessage

    # Start
    cont = await manager.handle_control(
        WSControlMessage(type="session.start", language_mode="hinglish", title="Standup Hinglish")
    )
    assert cont is True
    assert manager.state == "recording"

    # Stream 0.5s audio
    await manager.handle_audio_frame(b"\x01\x02" * 8000)

    # Pause (flushes first phrase)
    cont = await manager.handle_control(WSControlMessage(type="control.pause"))
    assert cont is True
    assert manager.state == "paused"

    # Audio while paused must be ignored
    bytes_before_pause = manager.total_audio_bytes
    await manager.handle_audio_frame(b"\x01\x02" * 1000)
    assert manager.total_audio_bytes == bytes_before_pause

    # Resume and stream another 0.5s
    cont = await manager.handle_control(WSControlMessage(type="control.resume"))
    assert cont is True
    assert manager.state == "recording"
    await manager.handle_audio_frame(b"\x03\x04" * 8000)

    # Stop and save to PostgreSQL
    cont = await manager.handle_control(WSControlMessage(type="control.stop", auto_save=True))
    assert cont is False
    assert manager.state == "stopped"

    completed = [m for m in fake_ws.sent if m.get("type") == "session.completed"]
    assert len(completed) == 1
    evt = completed[0]
    assert evt["saved"] is True
    assert evt["transcription_id"] is not None
    assert "नमस्ते team, let's start the standup." in evt["full_text"]
    assert "Backend WebSocket engine is ready." in evt["full_text"]
    assert len(evt["segments"]) == 2

    # Verify persisted via Step 2 REST API
    res = await client.get(f"/api/v1/transcriptions/{evt['transcription_id']}")
    assert res.status_code == 200
    saved = res.json()
    assert saved["title"] == "Standup Hinglish"
    assert saved["language_mode"] == "hinglish"
    assert len(saved["segments"]) == 2
    assert saved["segments"][0]["sequence_index"] == 0
    assert saved["segments"][1]["sequence_index"] == 1


def test_websocket_endpoint_validation_and_control_flow():
    shared_phrases = [("Hello from WebSocket", "en")]
    with patch(
        "app.services.ws_session_manager.create_stt_adapter",
        side_effect=lambda provider, s: _FakeStreamingAdapter(shared_phrases),
    ):
        with TestClient(app) as tc:
            with tc.websocket_connect("/api/v1/ws/transcribe") as ws:
                ready = ws.receive_json()
                assert ready["type"] == "session.ready"
                assert ready["provider"] == "gemini_live"
                assert ready["model"] == "gemini-3.8-live"

                # Ping
                ws.send_text('{"type": "control.ping"}')
                assert ws.receive_json()["type"] == "pong"

                # Audio before start -> error
                ws.send_bytes(b"\x00\x01" * 100)
                err1 = ws.receive_json()
                assert err1["type"] == "error"
                assert err1["code"] == "NOT_RECORDING"

                # Invalid JSON -> error
                ws.send_text("not-json")
                err2 = ws.receive_json()
                assert err2["code"] == "INVALID_JSON"

                # Invalid control action -> error
                ws.send_text('{"type": "control.invalid"}')
                err3 = ws.receive_json()
                assert err3["code"] == "INVALID_CONTROL"

                # Start session
                ws.send_text('{"type": "session.start", "language_mode": "en"}')
                started = ws.receive_json()
                assert started["type"] == "session.started"

                # Invalid odd-byte PCM frame -> error
                ws.send_bytes(b"\x00\x01\x02")
                err4 = ws.receive_json()
                assert err4["code"] == "INVALID_AUDIO_FRAME"

                # Valid PCM frame
                ws.send_bytes(b"\x00\x01" * 1600)
                partial = ws.receive_json()
                assert partial["type"] == "transcript.partial"

                # Stop without DB save (test isolation)
                ws.send_text('{"type": "control.stop", "auto_save": false}')
                final_seg = ws.receive_json()
                assert final_seg["type"] == "transcript.final"
                completed = ws.receive_json()
                assert completed["type"] == "session.completed"
                assert completed["full_text"] == "Hello from WebSocket"
                assert completed["saved"] is False


@pytest.mark.asyncio
async def test_health_reports_gemini_live_readiness(client):
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["stt_provider"] == "gemini_live"
    assert body["gemini_model"] == "gemini-3.8-live"
    assert isinstance(body["gemini_configured"], bool)
    assert isinstance(body["stt_ready"], bool)
    # Never expose actual API key
    assert "GEMINI_API_KEY" not in str(body)


def test_silero_vad_local_onnx_silence_detection():
    from silero_vad import VADIterator, load_silero_vad

    vad_model = load_silero_vad(onnx=True)
    iterator = VADIterator(
        vad_model, threshold=0.5, sampling_rate=16000, min_silence_duration_ms=700
    )
    silence_frame = np.zeros(512, dtype=np.float32)
    assert iterator(silence_frame, return_seconds=False) is None
