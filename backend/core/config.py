import secrets
from typing import List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/inci_db"
    REDIS_URL: str = "redis://localhost:6379/0"
    # Groq API keys for user-facing LLM conclusions (30 req/min per key on free tier)
    # With 5 keys and cascade rotation: 150 req/min total capacity
    # Format in .env: GROQ_API_KEYS=key1,key2,key3,key4,key5
    GROQ_API_KEYS: str = ""  # Comma-separated keys from env

    @field_validator("GROQ_API_KEYS", mode="before")
    @classmethod
    def parse_groq_keys(cls, v):
        if isinstance(v, list):
            return ",".join(v)
        return v if v else ""

    @property
    def groq_api_keys_list(self) -> List[str]:
        """Parse GROQ_API_KEYS from comma-separated string"""
        if not self.GROQ_API_KEYS or self.GROQ_API_KEYS.strip() == "":
            return []
        return [
            key.strip()
            for key in self.GROQ_API_KEYS.split(",")
            if key.strip() and key.strip().startswith("gsk_")
        ]

    GROQ_REQUEST_LIMIT: int = (
        500  # Rotate key after 500 requests (safe margin below limits)
    )
    GROQ_MODEL: str = "llama-3.1-8b-instant"  # Meta Llama model via Groq

    # Ollama for background data enrichment (unlimited, local, free)
    OLLAMA_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.1"  # Local model for data ingestion scripts
    CHROMA_PATH: str = "./chroma_db"

    # Embedding Configuration - FREE: SentenceTransformers (local, no API key needed)
    # DUAL-MODEL SETUP for optimal multi-language support:
    # - Primary: all-MiniLM-L6-v2 (80MB) - fast, excellent for English/Latin ingredient names
    # - Multilingual: paraphrase-multilingual-MiniLM-L12-v2 (130MB) - for Russian/descriptions
    EMBEDDING_PROVIDER: str = (
        "sentence_transformers"  # Options: "sentence_transformers" (free)
    )
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"  # Primary model - fast, high quality
    EMBEDDING_MULTILINGUAL_MODEL: str = (
        "paraphrase-multilingual-MiniLM-L12-v2"  # For Russian text
    )
    EMBEDDING_LANGUAGE_DETECTION: bool = (
        True  # Auto-switch models based on text language
    )

    # OCR Configuration - FREE: Tesseract (local, no API key needed)
    OCR_APPROACH: str = "tesseract"  # Options: "tesseract" (free, local)
    TESSERACT_PATH: Optional[str] = (
        None  # Path to tesseract.exe (e.g., C:\\Program Files\\Tesseract-OCR\\tesseract.exe)
    )
    MAX_FILE_SIZE_MB: int = 10

    # App config
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "INCI Analyzer API"
    ADMIN_API_KEY: str = ""
    ENVIRONMENT: str = "development"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    DATA_HASH_SALT: str = "default_dev_hash_salt_replace_in_prod_1234567890"
    PROGRESS_RETENTION_DAYS: int = 365

    # Security config
    JWT_SECRET_KEY: str = ""
    ENCRYPTION_KEY: str = ""  # SEC FIX: Key for encrypting sensitive data (PII)

    # Admin-panel brute-force protection (Section 3 / PR-N).
    # Defaults match the spec in inci-analyzer-tz.md §3:
    # `/admin/login` 5 attempts / 15 min / IP, with a global lockout key
    # so an attacker rotating IPs still hits a hard ceiling.
    ADMIN_LOGIN_MAX_ATTEMPTS: int = 5
    ADMIN_LOGIN_LOCKOUT_SECONDS: int = 900
    ADMIN_LOGIN_GLOBAL_MAX_ATTEMPTS: int = 50
    
    # SMTP Configuration
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@incianalyzer.com"
    SMTP_FROM_NAME: str = "INCI Analyzer"
    FRONTEND_URL: str = "http://localhost:5173"

    POSTGRES_USER: str = ""
    POSTGRES_PASSWORD: str = ""
    POSTGRES_DB: str = ""
    RABBITMQ_USER: str = ""
    RABBITMQ_PASSWORD: str = ""
    GRAFANA_ADMIN_PASSWORD: str = ""
    PROMETHEUS_USERNAME: str = ""
    PROMETHEUS_PASSWORD: str = ""
    REDIS_PASSWORD: str = ""
    # Telegram Bot
    TELEGRAM_BOT_TOKEN: str = ""  # Bot token from @BotFather
    TELEGRAM_PAYMENT_TOKEN: str = ""  # Stripe/other payment provider token for Telegram
    TELEGRAM_WEBHOOK_SECRET: str = (
        ""  # Secret token for validating Telegram webhook requests
    )

    # Optional: path to Firebase service account JSON for FCM (mobile / web push tokens).
    FIREBASE_CREDENTIALS_PATH: str = ""

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    def model_post_init(self, __context):
        # Auto-configure Tesseract if path is provided
        if self.TESSERACT_PATH:
            try:
                import pytesseract

                pytesseract.pytesseract.tesseract_cmd = self.TESSERACT_PATH
            except ImportError:
                pass  # pytesseract not installed

        if self.ENVIRONMENT.lower() == "production":
            if not self.DATA_HASH_SALT or len(self.DATA_HASH_SALT) < 32:
                raise ValueError(
                    "DATA_HASH_SALT must be set to a secure value (min 32 chars) in production!"
                )
            if not self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be set to a secure value (min 32 chars) in production!"
                )
            if not self.ENCRYPTION_KEY or len(self.ENCRYPTION_KEY) < 32:
                raise ValueError(
                    "ENCRYPTION_KEY must be set to a secure value (min 32 chars) in production!"
                )
            if not self.DATABASE_URL:
                raise ValueError("DATABASE_URL must be set in production!")
            if not self.REDIS_URL:
                raise ValueError("REDIS_URL must be set in production!")
        else:
            # Non-production: never ship with empty or short secrets (removes unsafe static fallbacks elsewhere).
            if not self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 32:
                object.__setattr__(self, "JWT_SECRET_KEY", secrets.token_urlsafe(48))
            if not self.ENCRYPTION_KEY or len(self.ENCRYPTION_KEY) < 32:
                object.__setattr__(self, "ENCRYPTION_KEY", secrets.token_urlsafe(48))


settings = Settings()
