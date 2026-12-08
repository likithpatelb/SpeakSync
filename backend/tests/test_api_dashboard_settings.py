import pytest


@pytest.mark.asyncio
async def test_dashboard_stats_empty_and_populated(client):
    empty_res = await client.get("/api/v1/dashboard/stats")
    assert empty_res.status_code == 200
    empty_data = empty_res.json()
    assert empty_data["total_transcriptions"] == 0
    assert empty_data["total_words"] == 0
    assert empty_data["recent_transcriptions"] == []

    await client.post(
        "/api/v1/transcriptions",
        json={
            "title": "Session 1",
            "full_text": "Hello world from VaniFlow",
            "language_mode": "en",
            "duration_seconds": 10.0,
        },
    )
    await client.post(
        "/api/v1/transcriptions",
        json={
            "title": "Session 2",
            "full_text": "आज का session बहुत अच्छा था",
            "language_mode": "hinglish",
            "duration_seconds": 20.0,
        },
    )

    res = await client.get("/api/v1/dashboard/stats")
    assert res.status_code == 200
    stats = res.json()
    assert stats["total_transcriptions"] == 2
    assert stats["total_duration_seconds"] == 30.0
    assert stats["total_words"] == 10
    assert len(stats["language_breakdown"]) == 2
    assert len(stats["recent_transcriptions"]) == 2


@pytest.mark.asyncio
async def test_settings_get_and_update(client):
    get_res = await client.get("/api/v1/settings")
    assert get_res.status_code == 200
    defaults = get_res.json()
    assert defaults["default_language_mode"] == "hinglish"
    assert defaults["preferred_model"] == "small"
    assert defaults["auto_save_on_stop"] is True

    put_res = await client.put(
        "/api/v1/settings",
        json={
            "default_language_mode": "auto",
            "preferred_model": "medium",
            "hinglish_script_preference": "devanagari",
            "auto_save_on_stop": False,
            "vad_sensitivity": "high",
        },
    )
    assert put_res.status_code == 200
    updated = put_res.json()
    assert updated["default_language_mode"] == "auto"
    assert updated["preferred_model"] == "medium"
    assert updated["hinglish_script_preference"] == "devanagari"
    assert updated["auto_save_on_stop"] is False
    assert updated["vad_sensitivity"] == "high"

    # Confirm persisted
    refetch = await client.get("/api/v1/settings")
    assert refetch.status_code == 200
    assert refetch.json()["preferred_model"] == "medium"

    # Invalid enum rejected
    bad = await client.put("/api/v1/settings", json={"preferred_model": "huge"})
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "VALIDATION_ERROR"
