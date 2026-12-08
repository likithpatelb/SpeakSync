from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.settings import UserSettings
from app.schemas.settings import UserSettingsUpdate


class SettingsRepository:
    """Async repository for persisted workspace preferences."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_or_create_default(
        self, workspace_key: str = "default_workspace"
    ) -> UserSettings:
        stmt = select(UserSettings).where(
            UserSettings.workspace_key == workspace_key
        )
        settings_obj = (await self.session.execute(stmt)).scalar_one_or_none()
        if settings_obj is None:
            settings_obj = UserSettings(workspace_key=workspace_key)
            self.session.add(settings_obj)
            await self.session.commit()
            await self.session.refresh(settings_obj)
        return settings_obj

    async def update(
        self, settings_obj: UserSettings, payload: UserSettingsUpdate
    ) -> UserSettings:
        update_data = payload.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            if value is not None:
                setattr(settings_obj, field, value)

        await self.session.commit()
        await self.session.refresh(settings_obj)
        return settings_obj
