"""Application configuration using Pydantic Settings."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "PaperPulse - Document Intelligence System"
    APP_VERSION: str = "1.0.0"

    # Storage & Database
    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    DATA_DIR: Path = BASE_DIR / "data"
    UPLOAD_DIR: Path = DATA_DIR / "uploads"
    DATABASE_URL: str = f"sqlite:///{(DATA_DIR / 'docintel.db').as_posix()}"

    # Processing limits & OCR
    MAX_FILE_SIZE_MB: int = 100
    MAX_WORKERS: int = 4
    OCR_DPI: int = 200
    OCR_CONFIDENCE_THRESHOLD: float = 0.72
    PDF_TEXT_THRESHOLD: int = 30
    PDF_PAGE_BATCH_SIZE: int = 25

    # AI Extraction
    LLM_PROVIDER: str = "auto"  # auto | openai | gemini | none
    OPENAI_API_KEY: str | None = None
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-2.0-flash"

    # Validation
    AMOUNT_TOLERANCE: float = 0.02

    # Semantic Search
    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    SEMANTIC_MIN_SCORE: float = 0.52

    # Security / CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]
    API_KEY: str | None = None  # Optional bearer/header API key for production
    ENVIRONMENT: str = "development"
    # Production format: JSON object mapping opaque bearer tokens to stable user IDs.
    USER_TOKENS: dict[str, str] = {}


settings = Settings()
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
