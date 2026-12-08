from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db

router = APIRouter(tags=["Health"])


@router.get("/health")
async def health_check(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Verify API availability, PostgreSQL connectivity, and speech engine state."""
    settings = get_settings()
    db_status = "disconnected"
    try:
        await db.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        db_status = "error"

    model_loaded = bool(getattr(request.app.state, "model_loaded", False))
    gemini_configured = bool(settings.GEMINI_API_KEY)
    stt_ready = (
        gemini_configured
        if settings.STT_PROVIDER == "gemini_live"
        else model_loaded
    )

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "db": db_status,
        "stt_provider": settings.STT_PROVIDER,
        "gemini_model": settings.GEMINI_LIVE_MODEL,
        "gemini_configured": gemini_configured,
        "stt_ready": stt_ready,
        "whisper_model": settings.WHISPER_MODEL_SIZE,
        "model_loaded": model_loaded,
    }
