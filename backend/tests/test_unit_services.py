from datetime import datetime, timezone
from uuid import uuid4

from app.models.transcription import Transcription, TranscriptionSegment
from app.repositories.transcription_repo import count_words
from app.services.transcription_service import format_export, ms_to_srt_time


def test_count_words_multilingual():
    assert count_words("") == 0
    assert count_words("Hello world") == 2
    assert count_words("आज का meeting चार बजे है") == 6
    assert count_words("  नमस्ते   team, let's   start  ") == 4


def test_ms_to_srt_time_formatting():
    assert ms_to_srt_time(0) == "00:00:00,000"
    assert ms_to_srt_time(450) == "00:00:00,450"
    assert ms_to_srt_time(65_120) == "00:01:05,120"
    assert ms_to_srt_time(3_661_005) == "01:01:01,005"


def test_format_export_all_formats():
    now = datetime(2026, 12, 8, 12, 0, 0, tzinfo=timezone.utc)
    tid = uuid4()
    record = Transcription(
        id=tid,
        workspace_key="default_workspace",
        title="Hinglish Standup",
        full_text="आज का deployment ready है। Let's ship it.",
        original_text="आज का deployment ready है। Let's ship it.",
        language_mode="hinglish",
        detected_languages=["hi", "en"],
        duration_seconds=12.5,
        word_count=8,
        status="completed",
        model_used="faster-whisper-small",
        is_pinned=False,
        created_at=now,
        updated_at=now,
        segments=[
            TranscriptionSegment(
                id=uuid4(),
                transcription_id=tid,
                sequence_index=0,
                text="आज का deployment ready है।",
                detected_language="hi",
                start_ms=0,
                end_ms=4200,
                confidence=0.92,
                created_at=now,
            ),
            TranscriptionSegment(
                id=uuid4(),
                transcription_id=tid,
                sequence_index=1,
                text="Let's ship it.",
                detected_language="en",
                start_ms=4500,
                end_ms=7100,
                confidence=0.95,
                created_at=now,
            ),
        ],
    )

    txt_content, txt_mime, txt_name = format_export(record, "txt")
    assert txt_mime.startswith("text/plain")
    assert txt_name == "Hinglish_Standup.txt"
    assert "Hinglish Standup" in txt_content
    assert "deployment ready" in txt_content

    md_content, md_mime, md_name = format_export(record, "md")
    assert md_mime.startswith("text/markdown")
    assert md_name == "Hinglish_Standup.md"
    assert "# Hinglish Standup" in md_content
    assert "## Timestamped Segments" in md_content

    json_content, json_mime, json_name = format_export(record, "json")
    assert json_mime.startswith("application/json")
    assert json_name == "Hinglish_Standup.json"
    assert '"language_mode": "hinglish"' in json_content

    srt_content, srt_mime, srt_name = format_export(record, "srt")
    assert srt_mime.startswith("application/x-subrip")
    assert srt_name == "Hinglish_Standup.srt"
    assert "00:00:00,000 --> 00:00:04,200" in srt_content
    assert "00:00:04,500 --> 00:00:07,100" in srt_content
