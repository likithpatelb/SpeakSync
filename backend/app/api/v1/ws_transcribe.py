import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.core.config import get_settings
from app.schemas.ws import WSControlMessage
from app.services.ws_session_manager import WSSessionManager

logger = logging.getLogger("vaniflow.ws")
router = APIRouter(tags=["WebSocket Transcription"])

_active_sessions = 0


@router.websocket("/ws/transcribe")
async def websocket_transcribe(websocket: WebSocket) -> None:
    """Real-time bidirectional WebSocket endpoint for streaming PCM16 audio."""
    global _active_sessions
    settings = get_settings()

    await websocket.accept()

    if _active_sessions >= settings.MAX_CONCURRENT_WS_SESSIONS:
        await websocket.send_json(
            {
                "type": "error",
                "code": "SERVER_BUSY",
                "message": "Maximum concurrent transcription sessions reached.",
                "recoverable": False,
            }
        )
        await websocket.close(code=1013)
        return

    _active_sessions += 1
    manager = WSSessionManager(websocket, settings=settings)

    try:
        active_model = (
            settings.GEMINI_LIVE_MODEL
            if settings.STT_PROVIDER == "gemini_live"
            else f"faster-whisper-{settings.WHISPER_MODEL_SIZE}"
        )
        await manager.send_json(
            {
                "type": "session.ready",
                "session_id": manager.session_id,
                "provider": settings.STT_PROVIDER,
                "model": active_model,
            }
        )

        while True:
            message = await websocket.receive()
            msg_type = message.get("type")

            if msg_type == "websocket.disconnect":
                break

            if "bytes" in message and message["bytes"] is not None:
                await manager.handle_audio_frame(message["bytes"])
                continue

            if "text" in message and message["text"] is not None:
                try:
                    raw = json.loads(message["text"])
                except json.JSONDecodeError:
                    await manager.send_error(
                        "INVALID_JSON", "Control message must be valid JSON."
                    )
                    continue

                if not isinstance(raw, dict):
                    await manager.send_error(
                        "INVALID_CONTROL", "Control message must be a JSON object."
                    )
                    continue

                try:
                    control = WSControlMessage.model_validate(raw)
                except ValidationError as exc:
                    await manager.send_error(
                        "INVALID_CONTROL",
                        f"Invalid control payload: {exc.errors()[0]['msg']}",
                    )
                    continue

                should_continue = await manager.handle_control(control)
                if not should_continue:
                    break

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected (session=%s)", manager.session_id)
    except Exception:
        logger.exception("Unexpected error in WebSocket session %s", manager.session_id)
        await manager.send_error(
            "INTERNAL_WS_ERROR",
            "An unexpected WebSocket error occurred.",
            recoverable=False,
        )
    finally:
        await manager.cleanup()
        _active_sessions = max(0, _active_sessions - 1)
