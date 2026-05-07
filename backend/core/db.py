from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from backend.core.config import settings

# Use centralized settings to avoid env drift between modules
DATABASE_URL = settings.DATABASE_URL

# Robust asyncpg pool settings:
# - smaller steady pool for local/dev stability
# - pre_ping + recycle to avoid stale sockets
# - statement_cache_size=0 for pgbouncer compatibility
engine = create_async_engine(
    DATABASE_URL,
    echo=False,  # Set to True for verbose SQL query logging
    future=True,
    pool_size=8,
    max_overflow=12,
    pool_timeout=30,
    pool_pre_ping=True,
    pool_recycle=300,
    pool_use_lifo=True,
    connect_args={
        "timeout": 10,
        "command_timeout": 30,
        "statement_cache_size": 0,
    },
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

Base = declarative_base()

async def get_db():
    """Dependency for providing a database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
