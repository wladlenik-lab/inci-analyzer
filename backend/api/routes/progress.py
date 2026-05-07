import hashlib
import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy import delete, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.api.deps import get_admin
from backend.api.models.requests import ProgressEntryCreateRequest
from backend.api.models.responses import ProgressEntryResponse
from backend.core.config import settings
from backend.core.db import get_db
from backend.models.models import Analysis, ProgressEntry

router = APIRouter()
logger = logging.getLogger(__name__)

# In-memory fallback storage for temporary DB outages.
_fallback_entries: dict[str, list[dict]] = {}
_fallback_entry_id = 1


def _hash_client_id(client_id: str) -> str:
    normalized = (client_id or "").strip()
    if not normalized or len(normalized) < 3 or len(normalized) > 128:
        raise ValueError("Invalid client_id length.")
    raw = f"{settings.DATA_HASH_SALT}:{normalized}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _to_progress_response(client_id: str, entry: dict) -> ProgressEntryResponse:
    created_at = entry.get("created_at")
    if isinstance(created_at, datetime):
        created_at = created_at.isoformat()
    return ProgressEntryResponse(
        id=int(entry["id"]),
        client_id=client_id,
        analysis_id=entry.get("analysis_id"),
        mood_score=int(entry["mood_score"]),
        symptom_level=int(entry["symptom_level"]),
        note=entry.get("note") or "",
        created_at=created_at,
    )


@router.get("/{client_id}", response_model=list[ProgressEntryResponse])
async def list_progress_entries(
    client_id: str = Path(..., min_length=3, max_length=128),
    db: AsyncSession = Depends(get_db),
):
    try:
        hashed_client_id = _hash_client_id(client_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    try:
        stmt = (
            select(ProgressEntry)
            .where(ProgressEntry.client_id == hashed_client_id)
            .order_by(ProgressEntry.created_at.desc())
            .limit(120)
        )
        res = await db.execute(stmt)
        entries = res.scalars().all()
        return [
            ProgressEntryResponse(
                id=e.id,
                client_id=client_id,
                analysis_id=e.analysis_id,
                mood_score=e.mood_score,
                symptom_level=e.symptom_level,
                note=e.note or "",
                created_at=e.created_at.isoformat(),
            )
            for e in entries
        ]
    except Exception as e:
        logger.warning(f"Progress list fallback activated: {e}")
        fallback = _fallback_entries.get(hashed_client_id, [])
        return [
            _to_progress_response(client_id, item) for item in reversed(fallback[-120:])
        ]


@router.post("/", response_model=ProgressEntryResponse)
async def create_progress_entry(
    payload: ProgressEntryCreateRequest, db: AsyncSession = Depends(get_db)
):
    global _fallback_entry_id
    try:
        hashed_client_id = _hash_client_id(payload.client_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    try:
        # FIX #5 partial: Rate-limit entries per client — max 500 per client_id
        count_stmt = (
            select(func.count())
            .select_from(ProgressEntry)
            .where(ProgressEntry.client_id == hashed_client_id)
        )
        count_res = await db.execute(count_stmt)
        entry_count = count_res.scalar_one() or 0
        if entry_count >= 500:
            raise HTTPException(
                status_code=429,
                detail="Progress entry limit reached for this client. Delete old entries first.",
            )

        if payload.analysis_id:
            analysis_check = await db.execute(
                select(Analysis.id).where(Analysis.id == payload.analysis_id)
            )
            if not analysis_check.scalar_one_or_none():
                raise HTTPException(
                    status_code=404, detail="Linked analysis not found."
                )

        entry = ProgressEntry(
            client_id=hashed_client_id,
            analysis_id=payload.analysis_id,
            mood_score=payload.mood_score,
            symptom_level=payload.symptom_level,
            note=payload.note or "",
        )
        db.add(entry)
        await db.commit()
        await db.refresh(entry)

        # Audit-safe logging: log action without payload note/mood details
        logger.info(
            f"Progress entry created for hashed client ID {hashed_client_id[:8]}..."
        )

        return ProgressEntryResponse(
            id=entry.id,
            client_id=payload.client_id,
            analysis_id=entry.analysis_id,
            mood_score=entry.mood_score,
            symptom_level=entry.symptom_level,
            note=entry.note or "",
            created_at=entry.created_at.isoformat(),
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Progress create fallback activated: {e}")
        fallback_entry = {
            "id": _fallback_entry_id,
            "analysis_id": payload.analysis_id,
            "mood_score": payload.mood_score,
            "symptom_level": payload.symptom_level,
            "note": payload.note or "",
            "created_at": datetime.now(timezone.utc),
        }
        _fallback_entry_id += 1
        _fallback_entries.setdefault(hashed_client_id, []).append(fallback_entry)
        return _to_progress_response(payload.client_id, fallback_entry)


@router.delete("/cleanup/retention")
async def cleanup_old_progress_entries(
    db: AsyncSession = Depends(get_db), admin: str = Depends(get_admin)
):
    """
    Admin or cron job endpoint to clean up old progress entries based on retention policy.
    """
    retention_days = settings.PROGRESS_RETENTION_DAYS
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=retention_days)

    stmt = delete(ProgressEntry).where(ProgressEntry.created_at < cutoff_date)
    res = await db.execute(stmt)
    await db.commit()

    deleted_count = res.rowcount or 0
    logger.info(
        f"Retention cleanup executed. Deleted {deleted_count} progress entries older than {retention_days} days."
    )

    return {"deleted": deleted_count, "retention_days": retention_days}


@router.delete("/{client_id}")
async def delete_progress_entries(
    client_id: str = Path(..., min_length=3, max_length=128),
    db: AsyncSession = Depends(get_db),
):
    try:
        hashed_client_id = _hash_client_id(client_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    try:
        stmt = delete(ProgressEntry).where(ProgressEntry.client_id == hashed_client_id)
        res = await db.execute(stmt)
        await db.commit()

        # Audit-safe event for data deletion
        logger.info(
            f"Data deleted for hashed client ID {hashed_client_id[:8]}..., rows affected: {res.rowcount or 0}"
        )

        return {"deleted": int(res.rowcount or 0)}
    except Exception as e:
        logger.warning(f"Progress delete fallback activated: {e}")
        deleted = len(_fallback_entries.get(hashed_client_id, []))
        _fallback_entries.pop(hashed_client_id, None)
        return {"deleted": deleted}
