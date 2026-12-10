"""Database engine, session factory, and initialization helpers."""

from __future__ import annotations

from collections.abc import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from .config import settings
from .models import Base

connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
    future=True,
)

if settings.DATABASE_URL.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def init_db() -> None:
    """Create all database tables if they do not exist, and apply lightweight column migrations."""
    Base.metadata.create_all(bind=engine)
    if settings.DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = {
                row[1]
                for row in conn.exec_driver_sql("PRAGMA table_info(documents)").fetchall()
            }
            if "ocr_confidence" not in cols:
                conn.exec_driver_sql(
                    "ALTER TABLE documents ADD COLUMN ocr_confidence FLOAT"
                )
            if "owner_id" not in cols:
                conn.exec_driver_sql(
                    "ALTER TABLE documents ADD COLUMN owner_id VARCHAR(128)"
                )
            if settings.ENVIRONMENT.lower() != "production":
                conn.exec_driver_sql(
                    "UPDATE documents SET owner_id = 'local' WHERE owner_id IS NULL"
                )
    else:
        with engine.begin() as conn:
            conn.exec_driver_sql(
                "ALTER TABLE documents ADD COLUMN IF NOT EXISTS owner_id VARCHAR(128)"
            )
            if settings.ENVIRONMENT.lower() != "production":
                conn.exec_driver_sql(
                    "UPDATE documents SET owner_id = 'local' WHERE owner_id IS NULL"
                )


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
