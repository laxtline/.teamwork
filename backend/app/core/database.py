import logging
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "postgres", "db", "host.docker.internal", "redis"}


def database_url() -> str:
    """Adapt hosted Postgres URLs for asyncpg."""
    url = settings.DATABASE_URL
    if not url:
        return url

    for prefix in ("postgres://", "postgresql://", "postgresql+psycopg2://", "postgresql+psycopg://"):
        if url.startswith(prefix):
            url = "postgresql+asyncpg://" + url[len(prefix):]
            break

    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))

    ssl_mode = query.pop("sslmode", None)
    query.pop("channel_binding", None)  # asyncpg rejects this libpq option
    query.pop("pgbouncer", None)

    host = (parts.hostname or "").lower()
    is_local = host in LOCAL_HOSTS

    if "ssl" not in query and ssl_mode not in {"disable", "allow"}:
        if ssl_mode in {"require", "prefer"}:
            query["ssl"] = "require"
        elif ssl_mode in {"verify-ca", "verify-full"}:
            query["ssl"] = ssl_mode
        elif not is_local:
            query["ssl"] = "require"

    # Turn off asyncpg's statement cache when connecting through Neon's pooler.
    if "-pooler" in host:
        query.setdefault("statement_cache_size", "0")

    return urlunsplit(parts._replace(query=urlencode(query)))


engine = create_async_engine(
    database_url(),
    hide_parameters=True,
    pool_pre_ping=True,
    pool_recycle=300,
    pool_size=settings.DB_POOL_SIZE,
    max_overflow=settings.DB_MAX_OVERFLOW,
)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()


# create_all leaves existing tables alone, so older databases need these columns added separately.
ADDITIVE_COLUMNS = (
    ("users", "bio", "VARCHAR(1000)"),
    ("users", "theme", "VARCHAR(10) NOT NULL DEFAULT 'system'"),
)


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        for table, column, ddl in ADDITIVE_COLUMNS:
            try:
                await conn.execute(
                    text(f'ALTER TABLE "{table}" ADD COLUMN IF NOT EXISTS "{column}" {ddl}')
                )
            except Exception as exc:
                logger.warning("Could not ensure %s.%s exists: %s", table, column, type(exc).__name__)


async def ping_db() -> bool:
    from sqlalchemy import text

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


async def close_db():
    await engine.dispose()
