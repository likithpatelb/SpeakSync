from functools import lru_cache
from pathlib import Path
from typing import List, Literal, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    APP_NAME: str = "VaniFlow"
    APP_ENV: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = (
        "postgresql+asyncpg://vaniflow:vaniflow_dev_password@localhost:5432/vaniflow"
    )
    DATABASE_URL_SYNC: str = (
        "postgresql+psycopg://vaniflow:vaniflow_dev_password@localhost:5432/vaniflow"
    )

    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    STT_PROVIDER: Literal["gemini_live", "faster_whisper"] = "gemini_live"
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_LIVE_MODEL: str = "gemini-3.8-live"
    GEMINI_API_VERSION: str = "v1alpha"
    GEMINI_CONNECT_TIMEOUT_SECONDS: float = 10.0

    WHISPER_MODEL_SIZE: str = "small"
    WHISPER_DEVICE: str = "cpu"
    WHISPER_COMPUTE_TYPE: str = "int8"
    WHISPER_DOWNLOAD_ROOT: str = "./models"
    MAX_CONCURRENT_WS_SESSIONS: int = 5
    MAX_AUDIO_BUFFER_SECONDS: int = 30
    STT_WORKER_THREADS: int = 2

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_PATH) if ROOT_ENV_PATH.exists() else ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
