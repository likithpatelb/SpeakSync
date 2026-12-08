import json
import re
from typing import Tuple

from app.models.transcription import Transcription
from app.schemas.transcription import ExportFormat, TranscriptionDetail


def ms_to_srt_time(ms: int) -> str:
    """Convert milliseconds to SubRip timestamp format HH:MM:SS,mmm."""
    safe_ms = max(0, int(ms))
    hours, rem = divmod(safe_ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1_000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def _safe_filename(title: str, ext: str) -> str:
    slug = re.sub(r"[^\w\s-]", "", title, flags=re.UNICODE).strip()
    slug = re.sub(r"[-\s]+", "_", slug)[:64] or "transcription"
    return f"{slug}.{ext}"


def format_export(
    record: Transcription, fmt: ExportFormat
) -> Tuple[str, str, str]:
    """Return (content, media_type, filename) for the requested export format."""
    detail = TranscriptionDetail.model_validate(record)

    if fmt == "txt":
        lines = [
            detail.title,
            "=" * len(detail.title),
            f"Language Mode: {detail.language_mode} | Words: {detail.word_count} | Duration: {detail.duration_seconds:.1f}s",
            f"Created: {detail.created_at.isoformat()}",
            "",
            detail.full_text,
        ]
        return (
            "\n".join(lines),
            "text/plain; charset=utf-8",
            _safe_filename(detail.title, "txt"),
        )

    if fmt == "md":
        lines = [
            f"# {detail.title}",
            "",
            f"- **Language Mode:** `{detail.language_mode}`",
            f"- **Detected Languages:** {', '.join(detail.detected_languages) or 'N/A'}",
            f"- **Duration:** {detail.duration_seconds:.1f}s",
            f"- **Word Count:** {detail.word_count}",
            f"- **Status:** {detail.status}",
            f"- **Created:** {detail.created_at.isoformat()}",
            "",
            "## Transcript",
            "",
            detail.full_text,
        ]
        if detail.segments:
            lines.extend(["", "## Timestamped Segments", ""])
            for seg in detail.segments:
                lang_tag = f"[{seg.detected_language}] " if seg.detected_language else ""
                lines.append(
                    f"- `{ms_to_srt_time(seg.start_ms)} -> {ms_to_srt_time(seg.end_ms)}` {lang_tag}{seg.text}"
                )
        return (
            "\n".join(lines),
            "text/markdown; charset=utf-8",
            _safe_filename(detail.title, "md"),
        )

    if fmt == "json":
        payload = detail.model_dump(mode="json")
        return (
            json.dumps(payload, ensure_ascii=False, indent=2),
            "application/json; charset=utf-8",
            _safe_filename(detail.title, "json"),
        )

    # SRT subtitle format
    srt_blocks = []
    if detail.segments:
        for idx, seg in enumerate(detail.segments, start=1):
            end_ms = max(seg.end_ms, seg.start_ms + 500)
            srt_blocks.append(
                f"{idx}\n{ms_to_srt_time(seg.start_ms)} --> {ms_to_srt_time(end_ms)}\n{seg.text}"
            )
    else:
        duration_ms = max(1000, int(detail.duration_seconds * 1000))
        srt_blocks.append(
            f"1\n{ms_to_srt_time(0)} --> {ms_to_srt_time(duration_ms)}\n{detail.full_text}"
        )

    return (
        "\n\n".join(srt_blocks) + "\n",
        "application/x-subrip; charset=utf-8",
        _safe_filename(detail.title, "srt"),
    )
