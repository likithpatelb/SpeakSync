import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import engine
from app.core.exceptions import register_exception_handlers
from app.services.whisper_fallback_stt import get_whisper_registry

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger("vaniflow")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle handler."""
    logger.info("Starting %s backend (%s)...", settings.APP_NAME, settings.APP_ENV)
    app.state.model_loaded = False
    if settings.STT_PROVIDER == "faster_whisper":
        try:
            registry = get_whisper_registry(settings)
            registry.load_models()
            app.state.model_loaded = registry.is_loaded
        except Exception:
            logger.exception("Failed preloading faster-whisper fallback model")
    else:
        logger.info(
            "Primary STT provider: %s (model=%s, configured=%s)",
            settings.STT_PROVIDER,
            settings.GEMINI_LIVE_MODEL,
            bool(settings.GEMINI_API_KEY),
        )
    yield
    logger.info("Shutting down %s backend...", settings.APP_NAME)
    get_whisper_registry(settings).shutdown()
    await engine.dispose()


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description="Real-Time Multilingual Speech-to-Text Transcription Platform",
    version="0.1.0",
    lifespan=lifespan,
)

register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/")
async def root() -> dict:
    return {
        "name": settings.APP_NAME,
        "docs": "/docs",
        "health": "/api/v1/health",
    }
