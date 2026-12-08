from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.repositories.settings_repo import SettingsRepository
from app.schemas.settings import UserSettingsRead, UserSettingsUpdate

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("", response_model=UserSettingsRead)
async def get_settings_endpoint(
    db: AsyncSession = Depends(get_db),
) -> UserSettingsRead:
    """Retrieve persisted workspace speech recognition and UI settings."""
    repo = SettingsRepository(db)
    settings_obj = await repo.get_or_create_default()
    return UserSettingsRead.model_validate(settings_obj)


@router.put("", response_model=UserSettingsRead)
async def update_settings_endpoint(
    payload: UserSettingsUpdate,
    db: AsyncSession = Depends(get_db),
) -> UserSettingsRead:
    """Update workspace speech recognition and UI preferences."""
    repo = SettingsRepository(db)
    settings_obj = await repo.get_or_create_default()
    updated = await repo.update(settings_obj, payload)
    return UserSettingsRead.model_validate(updated)
