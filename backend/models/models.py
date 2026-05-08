import enum
from datetime import datetime, timezone
from typing import (
    Optional,  # required for Mapped[Optional[...]] annotations in Python 3.14+
)

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from pgvector.sqlalchemy import Vector

from backend.core.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class IngredientType(str, enum.Enum):
    active = "active"
    emollient = "emollient"
    humectant = "humectant"
    preservative = "preservative"
    surfactant = "surfactant"
    emulsifier = "emulsifier"
    fragrance = "fragrance"
    colorant = "colorant"
    filler = "filler"
    uv_filter = "uv_filter"
    antioxidant = "antioxidant"
    problematic = "problematic"


class EvidenceLevel(str, enum.Enum):
    strong = "strong"
    moderate = "moderate"
    weak = "weak"
    none = "none"


class RegulatoryStatus(str, enum.Enum):
    allowed = "allowed"
    restricted = "restricted"
    prohibited = "prohibited"
    unknown = "unknown"


class AliasType(str, enum.Enum):
    inci = "inci"
    trade_name = "trade_name"
    common_name = "common_name"
    translation = "translation"


class SkinType(str, enum.Enum):
    oily = "oily"
    dry = "dry"
    sensitive = "sensitive"
    combination = "combination"
    normal = "normal"
    hair_dry = "hair_dry"
    hair_oily = "hair_oily"
    hair_damaged = "hair_damaged"
    hair_normal = "hair_normal"


class BenefitLevel(str, enum.Enum):
    high = "high"
    medium = "medium"
    low = "low"
    neutral = "neutral"
    avoid = "avoid"


class InteractionType(str, enum.Enum):
    synergy = "synergy"
    conflict = "conflict"
    neutral = "neutral"


class Severity(str, enum.Enum):
    strong = "strong"
    moderate = "moderate"
    weak = "weak"


class ProductCategory(str, enum.Enum):
    face_care = "face_care"
    hair_care = "hair_care"
    body_care = "body_care"


class InputType(str, enum.Enum):
    text = "text"
    photo = "photo"
    barcode = "barcode"


class EnrichmentStatus(str, enum.Enum):
    pending = "pending"
    in_progress = "in_progress"
    completed = "completed"
    failed = "failed"


class Ingredient(Base):
    __tablename__ = "ingredients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inci_name: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    slug: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    ingredient_type: Mapped[IngredientType] = mapped_column(
        Enum(IngredientType), nullable=False
    )
    safety_score: Mapped[float] = mapped_column(Float, nullable=True)
    comedogenicity: Mapped[int] = mapped_column(Integer, nullable=True)
    irritancy_score: Mapped[float] = mapped_column(Float, nullable=True)
    evidence_level: Mapped[EvidenceLevel] = mapped_column(
        Enum(EvidenceLevel), nullable=True
    )
    min_effective_concentration: Mapped[float] = mapped_column(Float, nullable=True)
    max_safe_concentration: Mapped[float] = mapped_column(Float, nullable=True)
    is_water_soluble: Mapped[bool] = mapped_column(Boolean, nullable=True)
    eu_status: Mapped[RegulatoryStatus] = mapped_column(
        Enum(RegulatoryStatus), nullable=True
    )
    fda_status: Mapped[RegulatoryStatus] = mapped_column(
        Enum(RegulatoryStatus), nullable=True
    )
    ewg_score: Mapped[int] = mapped_column(Integer, nullable=True)
    pubchem_cid: Mapped[int] = mapped_column(Integer, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    data_sources: Mapped[dict] = mapped_column(JSONB, nullable=True)

    embedding = mapped_column(Vector(384), nullable=True)

    confidence_score: Mapped[float] = mapped_column(Float, nullable=True)
    enrichment_status: Mapped[EnrichmentStatus] = mapped_column(
        Enum(EnrichmentStatus), default=EnrichmentStatus.completed
    )

    aliases = relationship(
        "IngredientAlias", back_populates="ingredient", cascade="all, delete-orphan"
    )
    functions = relationship(
        "IngredientFunction", back_populates="ingredient", cascade="all, delete-orphan"
    )
    skin_benefits = relationship(
        "IngredientSkinBenefit",
        back_populates="ingredient",
        cascade="all, delete-orphan",
    )


class IngredientAlias(Base):
    __tablename__ = "ingredient_aliases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    alias: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    language: Mapped[str] = mapped_column(String(10), nullable=True)
    alias_type: Mapped[AliasType] = mapped_column(Enum(AliasType), nullable=False)

    ingredient = relationship("Ingredient", back_populates="aliases")


class IngredientFunction(Base):
    __tablename__ = "ingredient_functions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    function_name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)

    ingredient = relationship("Ingredient", back_populates="functions")


class IngredientSkinBenefit(Base):
    __tablename__ = "ingredient_skin_benefits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    skin_type: Mapped[SkinType] = mapped_column(Enum(SkinType), nullable=False)
    benefit_level: Mapped[BenefitLevel] = mapped_column(
        Enum(BenefitLevel), nullable=False
    )
    explanation: Mapped[str] = mapped_column(Text, nullable=True)

    ingredient = relationship("Ingredient", back_populates="skin_benefits")


class IngredientInteraction(Base):
    __tablename__ = "ingredient_interactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_a_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_b_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    interaction_type: Mapped[InteractionType] = mapped_column(
        Enum(InteractionType), nullable=False
    )
    severity: Mapped[Severity] = mapped_column(Enum(Severity), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(Text, nullable=True)


class ProductType(Base):
    __tablename__ = "product_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[ProductCategory] = mapped_column(
        Enum(ProductCategory), nullable=False
    )
    is_rinse_off: Mapped[bool] = mapped_column(Boolean, default=False)

    scoring_weights = relationship(
        "ScoringWeight",
        back_populates="product_type",
        uselist=False,
        cascade="all, delete-orphan",
    )


class ScoringWeight(Base):
    __tablename__ = "scoring_weights"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    product_type_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("product_types.id", ondelete="CASCADE"), nullable=False
    )
    safety_weight: Mapped[float] = mapped_column(Float, nullable=False)
    efficacy_weight: Mapped[float] = mapped_column(Float, nullable=False)
    quality_weight: Mapped[float] = mapped_column(Float, nullable=False)
    synergy_weight: Mapped[float] = mapped_column(Float, nullable=False)

    product_type = relationship("ProductType", back_populates="scoring_weights")


class Analysis(Base):
    __tablename__ = "analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # FIX #36: Link every analysis to its owner.
    # nullable=True keeps existing anonymous rows valid; new rows always have user_id.
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    input_type: Mapped[InputType] = mapped_column(Enum(InputType), nullable=False)
    raw_input: Mapped[str] = mapped_column(Text, nullable=False)
    product_type_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("product_types.id", ondelete="SET NULL"), nullable=True
    )
    skin_type: Mapped[SkinType] = mapped_column(Enum(SkinType), nullable=True)
    parsed_ingredients: Mapped[dict] = mapped_column(JSONB, nullable=True)
    scores: Mapped[dict] = mapped_column(JSONB, nullable=True)
    final_score: Mapped[float] = mapped_column(Float, nullable=True)
    llm_output: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    processing_time_ms: Mapped[int] = mapped_column(Integer, nullable=True)

    # Relationship back to the owner (optional — owner may be deleted)
    user = relationship("User", foreign_keys=[user_id], backref="analyses")


class EnrichmentLog(Base):
    __tablename__ = "enrichment_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ingredient_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    status: Mapped[EnrichmentStatus] = mapped_column(
        Enum(EnrichmentStatus), nullable=False
    )
    sources_used: Mapped[list] = mapped_column(JSONB, nullable=True)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=True)
    details: Mapped[dict] = mapped_column(JSONB, nullable=True)


class UnknownIngredient(Base):
    __tablename__ = "unknown_ingredients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False)
    analysis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("analyses.id", ondelete="CASCADE"), nullable=True
    )
    llm_suggestion: Mapped[dict] = mapped_column(JSONB, nullable=True)
    is_resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved_ingredient_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ingredients.id", ondelete="SET NULL"), nullable=True
    )


class BarcodeCache(Base):
    __tablename__ = "barcode_cache"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    barcode: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class ProgressEntry(Base):
    __tablename__ = "progress_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    analysis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True
    )
    mood_score: Mapped[int] = mapped_column(Integer, nullable=False)
    symptom_level: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class AuthProvider(str, enum.Enum):
    email = "email"
    google = "google"
    apple = "apple"
    telegram = "telegram"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=True)
    auth_provider: Mapped[AuthProvider] = mapped_column(
        Enum(AuthProvider), default=AuthProvider.email, nullable=False
    )
    is_premium: Mapped[bool] = mapped_column(Boolean, default=False)

    # Email verification (nullable for backward compat with existing rows)
    is_email_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default="false"
    )
    email_verification_token: Mapped[Optional[str]] = mapped_column(
        String(255), nullable=True, index=True
    )
    email_verification_sent_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    # Premium subscription metadata
    premium_starts_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    premium_ends_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    premium_source: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    premium_granted_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    # Moderation
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    blocked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    blocked_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Activity tracking
    last_active: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )

    sessions = relationship(
        "UserSession", back_populates="user", cascade="all, delete-orphan"
    )
    profile = relationship(
        "UserProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    analysis_history = relationship(
        "AnalysisHistory", back_populates="user", cascade="all, delete-orphan"
    )


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    refresh_token: Mapped[str] = mapped_column(
        String(500), unique=True, index=True, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    user_agent: Mapped[str] = mapped_column(String(500), nullable=True)
    ip_address: Mapped[str] = mapped_column(String(45), nullable=True)

    user = relationship("User", back_populates="sessions")


class RoutineType(str, enum.Enum):
    morning = "morning"
    evening = "evening"
    other = "other"


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )

    first_name: Mapped[str] = mapped_column(String(255), nullable=True)
    last_name: Mapped[str] = mapped_column(String(255), nullable=True)
    age: Mapped[int] = mapped_column(Integer, nullable=True)
    gender: Mapped[str] = mapped_column(String(50), nullable=True)

    skin_type: Mapped[SkinType] = mapped_column(
        Enum(SkinType), default=SkinType.normal, nullable=True
    )
    sensitivity: Mapped[str] = mapped_column(String(20), default="low", nullable=True)
    concerns: Mapped[list] = mapped_column(JSONB, default=list, nullable=True)
    allergies: Mapped[list] = mapped_column(JSONB, default=list, nullable=True)
    pregnancy: Mapped[bool] = mapped_column(Boolean, default=False)
    strict_mode: Mapped[bool] = mapped_column(Boolean, default=False)

    hair_type: Mapped[str] = mapped_column(String(100), nullable=True)
    hair_concerns: Mapped[list] = mapped_column(JSONB, default=list, nullable=True)

    show_unknown_ingredients: Mapped[bool] = mapped_column(Boolean, default=True)
    concentration_unit: Mapped[str] = mapped_column(
        String(20), default="percent", nullable=True
    )
    show_conflicts: Mapped[bool] = mapped_column(Boolean, default=True)

    language: Mapped[str] = mapped_column(String(10), default="ru", nullable=True)
    theme: Mapped[str] = mapped_column(String(20), default="system", nullable=True)
    haptics: Mapped[bool] = mapped_column(Boolean, default=True)
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user = relationship("User", back_populates="profile")


class CosmeticProduct(Base):
    __tablename__ = "cosmetic_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    analysis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True
    )

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    brand: Mapped[str] = mapped_column(String(255), nullable=True)
    category: Mapped[ProductCategory] = mapped_column(
        Enum(ProductCategory), nullable=True
    )
    inci_text: Mapped[str] = mapped_column(Text, nullable=True)

    notes: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user = relationship("User")
    analysis = relationship("Analysis")
    routine_products = relationship(
        "RoutineProduct", back_populates="product", cascade="all, delete-orphan"
    )


class Routine(Base):
    __tablename__ = "routines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    routine_type: Mapped[RoutineType] = mapped_column(
        Enum(RoutineType), default=RoutineType.morning
    )
    notes: Mapped[str] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user = relationship("User")
    products = relationship(
        "RoutineProduct",
        back_populates="routine",
        cascade="all, delete-orphan",
        order_by="RoutineProduct.step_order",
    )


class RoutineProduct(Base):
    __tablename__ = "routine_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    routine_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("routines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    cosmetic_product_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("cosmetic_products.id", ondelete="CASCADE"), nullable=False
    )

    step_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    routine = relationship("Routine", back_populates="products")
    product = relationship("CosmeticProduct", back_populates="routine_products")


class RoutineTemplate(Base):
    __tablename__ = "routine_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    target_skin_type: Mapped[SkinType] = mapped_column(Enum(SkinType), nullable=True)
    target_concerns: Mapped[list] = mapped_column(JSONB, nullable=True)

    steps: Mapped[list] = mapped_column(
        JSONB, nullable=False
    )  # List of step descriptions/requirements

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )

    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class UserAuditLog(Base):
    """Persistent audit trail for user-facing security events.
    Supplements the file-based logger in AuditService for compliance.
    """

    __tablename__ = "user_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    request_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    details: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class AnalysisHistory(Base):
    __tablename__ = "analysis_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    analysis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True
    )
    analysis_data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )

    user = relationship("User", back_populates="analysis_history")
