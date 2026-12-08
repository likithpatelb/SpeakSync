from uuid import uuid4

import pytest


@pytest.mark.asyncio
async def test_health_endpoint(client):
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db"] == "connected"


@pytest.mark.asyncio
async def test_create_get_update_restore_delete_transcription(client):
    payload = {
        "title": "Team Sync Meeting",
        "full_text": "नमस्ते team, आज हम API design finalize करेंगे।",
        "language_mode": "hinglish",
        "duration_seconds": 18.4,
        "model_used": "faster-whisper-small",
        "is_pinned": True,
        "segments": [
            {
                "sequence_index": 0,
                "text": "नमस्ते team,",
                "detected_language": "hi",
                "start_ms": 0,
                "end_ms": 2100,
                "confidence": 0.91,
            },
            {
                "sequence_index": 1,
                "text": "आज हम API design finalize करेंगे।",
                "detected_language": "hi",
                "start_ms": 2300,
                "end_ms": 6400,
                "confidence": 0.89,
            },
        ],
    }

    create_res = await client.post("/api/v1/transcriptions", json=payload)
    assert create_res.status_code == 201
    created = create_res.json()
    tid = created["id"]
    assert created["title"] == "Team Sync Meeting"
    assert created["word_count"] == 8
    assert created["status"] == "completed"
    assert created["original_text"] == payload["full_text"]
    assert created["detected_languages"] == ["hi"]
    assert len(created["segments"]) == 2

    # Get single
    get_res = await client.get(f"/api/v1/transcriptions/{tid}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == tid

    # Patch edit
    patch_res = await client.patch(
        f"/api/v1/transcriptions/{tid}",
        json={
            "title": "Updated Team Sync",
            "full_text": "नमस्ते team, आज हम REST API design finalize करेंगे।",
        },
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["title"] == "Updated Team Sync"
    assert patched["status"] == "edited"
    assert patched["word_count"] == 9
    assert patched["original_text"] == payload["full_text"]

    # Restore original
    restore_res = await client.post(f"/api/v1/transcriptions/{tid}/restore")
    assert restore_res.status_code == 200
    restored = restore_res.json()
    assert restored["full_text"] == payload["full_text"]
    assert restored["status"] == "completed"
    assert restored["word_count"] == 8

    # Export SRT & TXT
    export_srt = await client.get(f"/api/v1/transcriptions/{tid}/export?format=srt")
    assert export_srt.status_code == 200
    assert "00:00:00,000 --> 00:00:02,100" in export_srt.text
    assert "attachment;" in export_srt.headers["content-disposition"]

    export_txt = await client.get(f"/api/v1/transcriptions/{tid}/export?format=txt")
    assert export_txt.status_code == 200
    assert "Updated Team Sync" in export_txt.text

    # Delete
    del_res = await client.delete(f"/api/v1/transcriptions/{tid}")
    assert del_res.status_code == 204

    # Verify deleted -> 404 structured error
    missing_res = await client.get(f"/api/v1/transcriptions/{tid}")
    assert missing_res.status_code == 404
    assert missing_res.json()["error"]["code"] == "TRANSCRIPTION_NOT_FOUND"


@pytest.mark.asyncio
async def test_search_filter_sort_and_pagination(client):
    records = [
        {
            "title": "Morning English Standup",
            "full_text": "Yesterday I deployed the authentication service.",
            "language_mode": "en",
            "duration_seconds": 45.0,
            "is_pinned": False,
        },
        {
            "title": "हिंदी प्रोजेक्ट समीक्षा",
            "full_text": "आज की बैठक में हमने डेटाबेस स्कीमा पर चर्चा की।",
            "language_mode": "hi",
            "duration_seconds": 120.0,
            "is_pinned": True,
        },
        {
            "title": "Hinglish Client Demo",
            "full_text": "Client को demo बहुत पसंद आया, next week release करेंगे।",
            "language_mode": "hinglish",
            "detected_languages": ["en", "hi"],
            "duration_seconds": 75.0,
            "is_pinned": False,
        },
    ]

    for rec in records:
        res = await client.post("/api/v1/transcriptions", json=rec)
        assert res.status_code == 201

    # Search Hindi Devanagari word
    hi_search = await client.get("/api/v1/transcriptions", params={"q": "बैठक"})
    assert hi_search.status_code == 200
    assert hi_search.json()["total"] == 1
    assert hi_search.json()["items"][0]["language_mode"] == "hi"

    # Search English partial word
    en_search = await client.get("/api/v1/transcriptions", params={"q": "deploy"})
    assert en_search.status_code == 200
    assert en_search.json()["total"] == 1

    # Filter by language=hi (matches hi-locked AND hinglish with detected 'hi')
    lang_filter = await client.get("/api/v1/transcriptions", params={"language": "hi"})
    assert lang_filter.status_code == 200
    assert lang_filter.json()["total"] == 2

    # Filter pinned only
    pinned = await client.get("/api/v1/transcriptions", params={"pinned_only": True})
    assert pinned.status_code == 200
    assert pinned.json()["total"] == 1
    assert pinned.json()["items"][0]["title"] == "हिंदी प्रोजेक्ट समीक्षा"

    # Sort longest & paginate
    page1 = await client.get(
        "/api/v1/transcriptions", params={"sort": "longest", "page": 1, "limit": 2}
    )
    assert page1.status_code == 200
    body = page1.json()
    assert body["total"] == 3
    assert body["total_pages"] == 2
    assert len(body["items"]) == 2
    assert body["items"][0]["duration_seconds"] == 120.0


@pytest.mark.asyncio
async def test_validation_and_not_found_errors(client):
    bad_payload = {
        "title": "   ",
        "full_text": "Valid text",
        "language_mode": "invalid_lang",
        "duration_seconds": -5,
    }
    res = await client.post("/api/v1/transcriptions", json=bad_payload)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"

    not_found = await client.get(f"/api/v1/transcriptions/{uuid4()}")
    assert not_found.status_code == 404
    assert not_found.json()["error"]["code"] == "TRANSCRIPTION_NOT_FOUND"
