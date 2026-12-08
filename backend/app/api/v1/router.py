from fastapi import APIRouter

from app.api.v1 import dashboard, health, settings, transcriptions, ws_transcribe

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(transcriptions.router)
api_router.include_router(dashboard.router)
api_router.include_router(settings.router)
api_router.include_router(ws_transcribe.router)
