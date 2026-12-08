from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.repositories.transcription_repo import TranscriptionRepository
from app.schemas.transcription import DashboardStats

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(
    db: AsyncSession = Depends(get_db),
) -> DashboardStats:
    """Return aggregated metrics and recent records for the main dashboard."""
    repo = TranscriptionRepository(db)
    return await repo.get_dashboard_stats()
