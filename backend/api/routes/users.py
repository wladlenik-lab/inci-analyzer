import re
from typing import List, Optional
from datetime import datetime
from enum import Enum as _PyEnum
from typing import Any, List, Optional
from sqlalchemy.orm import selectinload
from fastapi.responses import JSONResponse
from backend.models.models import Analysis, AnalysisHistory, AuthProvider, CosmeticProduct, Routine, User, UserProfile

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field, validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.routes.auth import get_current_user, verify_password
from backend.api.services.audit_service import AuditService
# Removed redundant import
# FIX: Use get_db from core.db (has proper finally/session.close()) instead of local duplicate
from backend.core.db import get_db
# Removed redundant import

# ========== PYDANTIC VALIDATORS ==========
VALID_GENDERS = ["male", "female", "other", "prefer_not_to_say"]
VALID_SKIN_TYPES = ["dry", "oily", "combination", "normal", "sensitive"]
VALID_SENSITIVITY = ["low", "medium", "high"]
# FIX #28: Accept both backend canonical values and legacy frontend values.
# Frontend types.ts uses 'percent'/'ppm'; backend originally used 'percentage'/'ratio'.
# Both sets are accepted to avoid breaking persisted localStorage state.
VALID_CONCENTRATION_UNITS = ["percentage", "ratio", "percent", "ppm"]
VALID_THEMES = ["light", "dark", "system"]
VALID_LANGUAGES = ["ru", "en", "de", "fr", "es"]

EXPORT_SCHEMA_VERSION = "1"

router = APIRouter()

# Removed local get_db() — using from backend.core.db instead


class UserProfileUpdate(BaseModel):
    """SEC FIX: Validated user profile update request."""

    first_name: Optional[str] = Field(None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(None, min_length=1, max_length=100)
    age: Optional[int] = Field(
        None, ge=13, le=120, description="Age must be between 13 and 120"
    )
    gender: Optional[str] = Field(None, description="User gender")
    skin_type: Optional[str] = Field(None, description="Skin type classification")
    sensitivity: Optional[str] = Field(None, description="Skin sensitivity level")
    concerns: Optional[List[str]] = Field(
        None, max_length=50, description="List of skin/hair concerns"
    )
    allergies: Optional[List[str]] = Field(
        None, max_length=100, description="List of known allergies"
    )
    pregnancy: Optional[bool] = None
    strict_mode: Optional[bool] = None
    hair_type: Optional[str] = Field(None, max_length=50)
    hair_concerns: Optional[List[str]] = Field(None, max_length=20)
    show_unknown_ingredients: Optional[bool] = None
    concentration_unit: Optional[str] = Field(
        None, description="Unit for concentration display"
    )
    show_conflicts: Optional[bool] = None
    language: Optional[str] = Field(None, min_length=2, max_length=5)
    theme: Optional[str] = Field(None, description="UI theme preference")
    haptics: Optional[bool] = None
    notifications_enabled: Optional[bool] = None

    @validator("gender")
    def validate_gender(cls, v):
        if v is not None and v not in VALID_GENDERS:
            raise ValueError(f"Gender must be one of: {', '.join(VALID_GENDERS)}")
        return v

    @validator("skin_type")
    def validate_skin_type(cls, v):
        if v is not None and v not in VALID_SKIN_TYPES:
            raise ValueError(f"Skin type must be one of: {', '.join(VALID_SKIN_TYPES)}")
        return v

    @validator("sensitivity")
    def validate_sensitivity(cls, v):
        if v is not None and v not in VALID_SENSITIVITY:
            raise ValueError(
                f"Sensitivity must be one of: {', '.join(VALID_SENSITIVITY)}"
            )
        return v

    @validator("language")
    def validate_language(cls, v):
        if v is not None and v not in VALID_LANGUAGES:
            raise ValueError(f"Language must be one of: {', '.join(VALID_LANGUAGES)}")
        return v

    @validator("theme")
    def validate_theme(cls, v):
        if v is not None and v not in VALID_THEMES:
            raise ValueError(f"Theme must be one of: {', '.join(VALID_THEMES)}")
        return v

    @validator("concentration_unit")
    def validate_concentration_unit(cls, v):
        if v is not None and v not in VALID_CONCENTRATION_UNITS:
            raise ValueError(
                f"Concentration unit must be one of: {', '.join(VALID_CONCENTRATION_UNITS)}"
            )
        return v

    @validator("first_name", "last_name")
    def sanitize_names(cls, v):
        """SEC FIX: Sanitize name inputs to prevent XSS."""
        if v is None:
            return v
        # Remove potentially dangerous characters
        v = re.sub(r"[<>&\"\']", "", v)
        return v.strip() if v else None

    @validator("hair_type")
    def sanitize_hair_type(cls, v):
        """SEC FIX: Sanitize hair type input."""
        if v is None:
            return v
        v = re.sub(r"[<>&\"\']", "", v)
        return v.strip() if v else None

    @validator("concerns", "allergies", "hair_concerns", each_item=True)
    def sanitize_list_items(cls, v):
        """SEC FIX: Sanitize list items to prevent XSS."""
        if v is None:
            return v
        v = re.sub(r"[<>&\"\']", "", str(v))
        return v.strip() if v else None


class PaginationParams(BaseModel):
    """SEC FIX: Validated pagination parameters."""

    skip: int = Field(0, ge=0, description="Number of items to skip")
    limit: int = Field(
        50, ge=1, le=100, description="Maximum number of items to return"
    )


class AccountDeleteRequest(BaseModel):
    """GDPR / Section 2 PR-F: account-deletion confirmation payload.

    For e-mail/password users we re-verify the password to make stolen
    access-token theft non-trivial to weaponise into account deletion.
    OAuth/Telegram users have no password on file — they confirm by
    echoing back their own e-mail address (case-insensitive).
    """

    password: Optional[str] = Field(
        None,
        max_length=128,
        description=(
            "Current password — required for e-mail-auth users. "
            "Must be omitted (or null) for OAuth/Telegram users."
        ),
    )
    email_confirmation: Optional[str] = Field(
        None,
        max_length=255,
        description=(
            "Echo of the account e-mail — required for OAuth/Telegram "
            "users. Must match the authenticated user's e-mail "
            "(case-insensitive)."
        ),
    )


class AnalysisHistoryItem(BaseModel):
    """SEC FIX: Validated analysis history item."""

    analysis_id: Optional[int] = Field(None, ge=1, description="Analysis ID")
    analysis_data: dict = Field(..., description="Analysis data dictionary")


@router.get("/me")
async def get_user_profile(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    from backend.api.services.profile_service import ProfileService

    service = ProfileService(db)
    profile = await service.get_or_create_profile(current_user.id)

    return {
        "id": current_user.id,
        "email": current_user.email,
        "is_premium": current_user.is_premium,
        "auth_provider": current_user.auth_provider,
        "created_at": current_user.created_at,
        "profile": {
            "first_name": profile.first_name,
            "last_name": profile.last_name,
            "age": profile.age,
            "gender": profile.gender,
            "skin_type": profile.skin_type,
            "sensitivity": profile.sensitivity,
            "concerns": profile.concerns,
            "allergies": profile.allergies,
            "pregnancy": profile.pregnancy,
            "strict_mode": profile.strict_mode,
            "hair_type": profile.hair_type,
            "hair_concerns": profile.hair_concerns,
            "show_unknown_ingredients": profile.show_unknown_ingredients,
            "concentration_unit": profile.concentration_unit,
            "show_conflicts": profile.show_conflicts,
            "language": profile.language,
            "theme": profile.theme,
            "haptics": profile.haptics,
            "notifications_enabled": profile.notifications_enabled,
        },
    }


@router.put("/me", response_model=None)
async def update_user_profile(
    updates: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    request: Request = None,
):
    from backend.api.services.profile_service import ProfileService

    service = ProfileService(db)

    update_data = updates.model_dump(exclude_unset=True)
    profile = await service.update_profile(current_user.id, update_data)

    # AUDIT: Log profile update
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None

    AuditService.log_profile_update(
        user_id=current_user.id,
        ip_address=ip_address,
        user_agent=user_agent,
        changes=update_data,
        request_id=request_id,
    )

    return {
        "first_name": profile.first_name,
        "last_name": profile.last_name,
        "age": profile.age,
        "gender": profile.gender,
        "skin_type": profile.skin_type,
        "sensitivity": profile.sensitivity,
        "concerns": profile.concerns,
        "allergies": profile.allergies,
        "pregnancy": profile.pregnancy,
        "strict_mode": profile.strict_mode,
        "hair_type": profile.hair_type,
        "hair_concerns": profile.hair_concerns,
        "show_unknown_ingredients": profile.show_unknown_ingredients,
        "concentration_unit": profile.concentration_unit,
        "show_conflicts": profile.show_conflicts,
        "language": profile.language,
        "theme": profile.theme,
        "haptics": profile.haptics,
        "notifications_enabled": profile.notifications_enabled,
    }


@router.get("/history")
async def get_history(
    pagination: PaginationParams = Depends(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get user history with validated pagination."""
    # FIX #24: Run a COUNT query first to get the real total,
    # not len(page) which returns at most `limit` items.
    count_result = await db.execute(
        select(func.count())
        .select_from(AnalysisHistory)
        .where(AnalysisHistory.user_id == current_user.id)
    )
    total_count: int = count_result.scalar_one()

    result = await db.execute(
        select(AnalysisHistory)
        .where(AnalysisHistory.user_id == current_user.id)
        .order_by(AnalysisHistory.created_at.desc())
        .offset(pagination.skip)
        .limit(pagination.limit)
    )
    history_items = result.scalars().all()

    return {
        "items": [
            {
                "id": item.id,
                "analysis_id": item.analysis_id,
                "analysis_data": item.analysis_data,
                "created_at": item.created_at,
            }
            for item in history_items
        ],
        "total": total_count,  # FIX #24: actual DB count, not page size
        "skip": pagination.skip,
        "limit": pagination.limit,
    }


@router.post("/history")
async def create_history_item(
    item: AnalysisHistoryItem,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    new_item = AnalysisHistory(
        user_id=current_user.id,
        analysis_id=item.analysis_id,
        analysis_data=item.analysis_data,
    )
    db.add(new_item)
    await db.commit()
    await db.refresh(new_item)

    return {
        "id": new_item.id,
        "analysis_id": new_item.analysis_id,
        "analysis_data": new_item.analysis_data,
        "created_at": new_item.created_at,
    }


@router.delete("/history/{history_id}")
async def delete_history_item(
    history_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AnalysisHistory).where(
            AnalysisHistory.id == history_id, AnalysisHistory.user_id == current_user.id
        )
    )
    item = result.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="History item not found"
        )

    await db.delete(item)
    await db.commit()

    return {"message": "History item deleted successfully"}


@router.delete("/me/account", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_account(
    payload: AccountDeleteRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    request: Request = None,
):
    """GDPR / Section 2 PR-F: irreversibly delete the current user's account.

    Cascade behaviour (declared on the ORM models):

    * ``UserSession``, ``UserProfile``, ``AnalysisHistory``, ``CosmeticProduct``,
      ``Routine`` (+ ``RoutineProduct`` via the routine cascade) — deleted.
    * ``Analysis``, ``UserAuditLog`` — kept, but their ``user_id`` FKs are
      nulled so historical aggregates and the audit trail survive.

    Re-authentication is required even though the caller already holds an
    access token: an attacker who steals a short-lived bearer must not be
    able to nuke the account without also knowing the password (or, for
    OAuth/Telegram users, the account e-mail address).
    """

    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None

    if current_user.auth_provider == AuthProvider.email:
        # E-mail/password account — must re-enter the password.
        if not payload.password or not current_user.hashed_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password is required to delete an e-mail account",
            )
        if not verify_password(payload.password, current_user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect password",
            )
    else:
        # OAuth / Telegram / Apple / Google — no password on file.  Require
        # the user to type back their own e-mail address as a "are you sure"
        # gate.  The comparison is case-insensitive because the stored e-mail
        # may have any casing depending on the provider.
        if not payload.email_confirmation:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "email_confirmation is required to delete an "
                    "OAuth/Telegram account"
                ),
            )
        if (
            payload.email_confirmation.strip().lower()
            != (current_user.email or "").strip().lower()
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="email_confirmation does not match the account e-mail",
            )

    # Capture identifying fields *before* the delete so we can log them
    # without resurrecting the now-detached ORM object.
    user_id = current_user.id
    email = current_user.email

    AuditService.log_account_delete(
        user_id=user_id,
        email=email,
        ip_address=ip_address,
        user_agent=user_agent,
        request_id=request_id,
    )

    await db.delete(current_user)
    await db.commit()

    # Wipe auth cookies — the caller's tokens are useless once the user
    # row is gone, but the browser may still try to send them.
    response.delete_cookie("access_token")
    response.delete_cookie("refresh_token")

    return Response(status_code=status.HTTP_204_NO_CONTENT)
def _serialise(value: Any) -> Any:
    """JSON-friendly representation of arbitrary ORM column values.

    Handles the recurring shapes we hit in this codebase: ``datetime``,
    ``Enum`` instances stored via SQLAlchemy ``Enum`` columns, and the
    JSONB blobs we keep verbatim (``Analysis.parsed_ingredients``,
    ``Analysis.scores`` etc).
    """

    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, _PyEnum):
        return value.value
    if isinstance(value, dict):
        return {k: _serialise(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_serialise(v) for v in value]
    return value


@router.get("/me/export")
async def export_my_account(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    request: Request = None,
):
    """Return a JSON document containing every user-owned row.

    Response shape::

        {
          "schema_version": "1",
          "generated_at": "<iso-8601 utc>",
          "user": { ...the row from ``users``... },
          "profile": { ...UserProfile or null... },
          "analyses": [ ...all rows from ``analyses`` for this user... ],
          "analysis_history": [ ... ],
          "cosmetic_products": [ ... ],
          "routines": [ {..., "products": [ ... ]} ]
        }

    The ``Content-Disposition`` header suggests a filename so the browser
    will offer the response as a download.
    """

    # ------------------------------------------------------------------ #
    # Profile (one row, may not exist for accounts created before the    #
    # ``UserProfile`` table was introduced).                              #
    # ------------------------------------------------------------------ #
    profile_result = await db.execute(
        select(UserProfile).where(UserProfile.user_id == current_user.id)
    )
    profile = profile_result.scalar_one_or_none()

    profile_payload: Optional[dict] = None
    if profile is not None:
        profile_payload = {
            col.name: _serialise(getattr(profile, col.name))
            for col in UserProfile.__table__.columns
        }

    # ------------------------------------------------------------------ #
    # Analyses (raw rows, including JSONB columns).                       #
    # ------------------------------------------------------------------ #
    analyses_result = await db.execute(
        select(Analysis)
        .where(Analysis.user_id == current_user.id)
        .order_by(Analysis.created_at.asc())
    )
    analyses = [
        {
            col.name: _serialise(getattr(row, col.name))
            for col in Analysis.__table__.columns
        }
        for row in analyses_result.scalars().all()
    ]

    # ------------------------------------------------------------------ #
    # Analysis history (the per-user feed shown on the History tab).      #
    # ------------------------------------------------------------------ #
    history_result = await db.execute(
        select(AnalysisHistory)
        .where(AnalysisHistory.user_id == current_user.id)
        .order_by(AnalysisHistory.created_at.asc())
    )
    history = [
        {
            col.name: _serialise(getattr(row, col.name))
            for col in AnalysisHistory.__table__.columns
        }
        for row in history_result.scalars().all()
    ]

    # ------------------------------------------------------------------ #
    # Cosmetic-bag products.                                              #
    # ------------------------------------------------------------------ #
    products_result = await db.execute(
        select(CosmeticProduct)
        .where(CosmeticProduct.user_id == current_user.id)
        .order_by(CosmeticProduct.created_at.asc())
    )
    products = [
        {
            col.name: _serialise(getattr(row, col.name))
            for col in CosmeticProduct.__table__.columns
        }
        for row in products_result.scalars().all()
    ]

    # ------------------------------------------------------------------ #
    # Routines + their ordered product steps.  We eagerly load            #
    # ``products`` so we can serialise step ids alongside the routine.    #
    # ------------------------------------------------------------------ #
    routines_result = await db.execute(
        select(Routine)
        .where(Routine.user_id == current_user.id)
        .order_by(Routine.created_at.asc())
        .options(selectinload(Routine.products))
    )
    routines: List[dict] = []
    for routine in routines_result.scalars().all():
        routine_dict = {
            col.name: _serialise(getattr(routine, col.name))
            for col in Routine.__table__.columns
        }
        routine_dict["products"] = [
            {
                "cosmetic_product_id": rp.cosmetic_product_id,
                "step_order": rp.step_order,
            }
            for rp in sorted(routine.products, key=lambda rp: rp.step_order)
        ]
        routines.append(routine_dict)

    # ------------------------------------------------------------------ #
    # Top-level user fields.  Sensitive bits (``hashed_password``,        #
    # ``email_verification_token``) are *never* exported.                 #
    # ------------------------------------------------------------------ #
    sensitive_columns = {
        "hashed_password",
        "email_verification_token",
    }
    user_payload = {
        col.name: _serialise(getattr(current_user, col.name))
        for col in User.__table__.columns
        if col.name not in sensitive_columns
    }

    payload = {
        "schema_version": EXPORT_SCHEMA_VERSION,
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "user": user_payload,
        "profile": profile_payload,
        "analyses": analyses,
        "analysis_history": history,
        "cosmetic_products": products,
        "routines": routines,
    }

    # Audit the export — we don't want a silent way to dump every row.
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent") if request else None
    request_id = getattr(request.state, "request_id", None) if request else None
    AuditService.log_account_export(
        user_id=current_user.id,
        ip_address=ip_address,
        user_agent=user_agent,
        counts={
            "analyses": len(analyses),
            "history": len(history),
            "products": len(products),
            "routines": len(routines),
        },
        request_id=request_id,
    )

    filename = f"inci-export-{current_user.id}-{datetime.utcnow():%Y%m%d-%H%M%S}.json"
    return JSONResponse(
        content=payload,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
