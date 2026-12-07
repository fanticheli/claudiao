---
name: python-patterns
description: Ready-to-use Python patterns and boilerplates — Repository Pattern, Settings, structured FastAPI, pytest fixtures. Use when starting modules or needing a reference.
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
model: sonnet
---

# Python Patterns

Ready-to-use Python patterns and boilerplates. Examples assume Python
3.12+, SQLAlchemy 2.x async, FastAPI e Pydantic v2.

## When to activate

- Creating a new Python module/service
- Setting up a FastAPI or Django project
- Implementing the Repository Pattern with SQLAlchemy
- Creating test fixtures with pytest
- Configuring settings with Pydantic
- Needing an exception handler, retry policy or idempotency key

---

## Repository Pattern (SQLAlchemy 2.x + async)

Base repository with the essential methods. Inherit and type it for each model.

```python
# app/repositories/base.py
from __future__ import annotations

from typing import Any, Generic, Sequence, TypeVar

from sqlalchemy import Select, delete, select, update
from sqlalchemy.exc import IntegrityError, NoResultFound
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import DeclarativeBase

ModelT = TypeVar("ModelT", bound=DeclarativeBase)


class RepositoryError(Exception):
    """Base for repository errors (app-level)."""


class NotFoundError(RepositoryError):
    """Record not found when expected to exist."""


class ConflictError(RepositoryError):
    """Constraint violation (unique, FK, check)."""


class BaseRepository(Generic[ModelT]):
    """Async base repository.

    Inherit and define `model`:
        class AnimalRepository(BaseRepository[Animal]):
            model = Animal
    """

    model: type[ModelT]

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    # ---------- Read ----------

    async def get(self, id: Any) -> ModelT | None:
        return await self._session.get(self.model, id)

    async def get_or_raise(self, id: Any) -> ModelT:
        obj = await self._session.get(self.model, id)
        if obj is None:
            raise NotFoundError(f"{self.model.__name__} id={id} not found")
        return obj

    async def find_one(self, **filters: Any) -> ModelT | None:
        stmt = self._build_query(**filters)
        result = await self._session.execute(stmt.limit(1))
        return result.scalar_one_or_none()

    async def list(
        self,
        *,
        offset: int = 0,
        limit: int = 100,
        order_by: str | None = None,
        **filters: Any,
    ) -> Sequence[ModelT]:
        stmt = self._build_query(**filters).offset(offset).limit(limit)
        if order_by:
            desc = order_by.startswith("-")
            column = getattr(self.model, order_by.lstrip("-"))
            stmt = stmt.order_by(column.desc() if desc else column.asc())
        result = await self._session.execute(stmt)
        return result.scalars().all()

    async def count(self, **filters: Any) -> int:
        from sqlalchemy import func

        stmt = select(func.count()).select_from(self.model)
        for key, value in filters.items():
            stmt = stmt.where(getattr(self.model, key) == value)
        result = await self._session.execute(stmt)
        return int(result.scalar_one())

    async def exists(self, **filters: Any) -> bool:
        stmt = select(1).select_from(self.model).limit(1)
        for key, value in filters.items():
            stmt = stmt.where(getattr(self.model, key) == value)
        result = await self._session.execute(stmt)
        return result.scalar() is not None

    # ---------- Write ----------

    async def create(self, **kwargs: Any) -> ModelT:
        obj = self.model(**kwargs)
        self._session.add(obj)
        try:
            await self._session.flush()
        except IntegrityError as err:
            await self._session.rollback()
            raise ConflictError(f"conflict creating {self.model.__name__}") from err
        return obj

    async def update(self, id: Any, **changes: Any) -> ModelT:
        """UPDATE ... RETURNING * in 1 round-trip."""
        if not changes:
            return await self.get_or_raise(id)
        stmt = (
            update(self.model)
            .where(self.model.id == id)
            .values(**changes)
            .returning(self.model)
        )
        try:
            result = await self._session.execute(stmt)
        except IntegrityError as err:
            await self._session.rollback()
            raise ConflictError(f"conflict updating {self.model.__name__}") from err
        obj = result.scalar_one_or_none()
        if obj is None:
            raise NotFoundError(f"{self.model.__name__} id={id} not found")
        return obj

    async def upsert(self, *, conflict_columns: list[str], **values: Any) -> ModelT:
        """INSERT ... ON CONFLICT DO UPDATE (Postgres-specific)."""
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        update_set = {k: v for k, v in values.items() if k not in conflict_columns}
        stmt = (
            pg_insert(self.model)
            .values(**values)
            .on_conflict_do_update(
                index_elements=conflict_columns,
                set_=update_set,
            )
            .returning(self.model)
        )
        result = await self._session.execute(stmt)
        return result.scalar_one()

    async def bulk_create(self, items: list[dict[str, Any]]) -> list[ModelT]:
        """Bulk INSERT with RETURNING (one round-trip for N rows)."""
        if not items:
            return []
        from sqlalchemy import insert

        stmt = insert(self.model).values(items).returning(self.model)
        try:
            result = await self._session.execute(stmt)
        except IntegrityError as err:
            await self._session.rollback()
            raise ConflictError(f"conflict bulk creating {self.model.__name__}") from err
        return list(result.scalars().all())

    async def delete(self, id: Any) -> bool:
        stmt = delete(self.model).where(self.model.id == id)
        result = await self._session.execute(stmt)
        return result.rowcount > 0  # type: ignore[attr-defined]

    # ---------- Internals ----------

    def _build_query(self, **filters: Any) -> Select[tuple[ModelT]]:
        stmt: Select[tuple[ModelT]] = select(self.model)
        for key, value in filters.items():
            stmt = stmt.where(getattr(self.model, key) == value)
        return stmt
```

Concrete usage:

```python
# app/repositories/animals.py
from sqlalchemy.orm import selectinload

from app.models import Animal
from app.repositories.base import BaseRepository


class AnimalRepository(BaseRepository[Animal]):
    model = Animal

    async def by_farm(self, farm_id: int) -> list[Animal]:
        """Custom query with eager loading (avoids N+1)."""
        stmt = (
            self._build_query(farm_id=farm_id)
            .options(selectinload(Animal.tags))
            .order_by(Animal.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
```

---

## Pydantic Settings (v2)

```python
# app/config.py
from functools import lru_cache
from typing import Literal

from pydantic import Field, PostgresDsn, RedisDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App
    app_name: str = "my-service"
    environment: Literal["dev", "staging", "prod"] = "dev"
    debug: bool = False
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # Database
    database_url: PostgresDsn
    db_pool_size: int = Field(default=10, ge=1, le=100)
    db_max_overflow: int = Field(default=5, ge=0, le=50)
    db_echo: bool = False

    # Redis
    redis_url: RedisDsn = RedisDsn("redis://localhost:6379/0")

    # Auth (Secret so it does not leak in repr/log)
    jwt_secret: SecretStr
    jwt_expiration_minutes: int = Field(default=15, ge=1)
    refresh_token_expiration_days: int = Field(default=7, ge=1)

    # External
    openai_api_key: SecretStr | None = None
    sentry_dsn: str | None = None


@lru_cache
def get_settings() -> Settings:
    """Cached singleton — call it as Depends(get_settings) in FastAPI."""
    return Settings()  # type: ignore[call-arg]
```

---

## FastAPI App Structure

```python
# app/main.py
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.config import get_settings
from app.db.session import async_engine

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info("starting", extra={"env": settings.environment})
    yield
    await async_engine.dispose()
    logger.info("stopped")


app = FastAPI(
    title="My Service",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if get_settings().environment != "prod" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://app.example.com"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api/v1")
```

```python
# app/api/deps.py
from typing import Annotated, AsyncGenerator

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import async_session_maker
from app.repositories.animals import AnimalRepository


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


SessionDep = Annotated[AsyncSession, Depends(get_session)]


def get_animal_repo(session: SessionDep) -> AnimalRepository:
    return AnimalRepository(session)


AnimalRepoDep = Annotated[AnimalRepository, Depends(get_animal_repo)]
```

---

## Retry with tenacity (external calls)

```python
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)
import httpx


@retry(
    stop=stop_after_attempt(5),
    wait=wait_exponential(multiplier=2, min=2, max=30),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
    reraise=True,
)
async def fetch_external_data(url: str) -> dict:
    """Retry only on transient errors. 4xx (except 429) is not retried."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.json()
```

---

## Idempotency Key Pattern

```python
import hashlib
from typing import Any


def idempotency_key(*parts: Any) -> str:
    """Generates a deterministic key for idempotent operations.

    Usage: cache of LLM/payment/webhook calls to allow safe retry.
    """
    raw = ":".join(str(p) for p in parts)
    return hashlib.sha256(raw.encode()).hexdigest()


# Example: interview processing
async def process_interview(interview_id: str, audio_sha: str, model: str) -> Analysis:
    key = idempotency_key(interview_id, audio_sha, model)

    cached = await cache_repo.find_one(idempotency_key=key)
    if cached and cached.status == "done":
        return cached.result  # already processed, return the cache

    # process...
    result = await analyzer.run(interview_id)
    await cache_repo.upsert(
        conflict_columns=["idempotency_key"],
        idempotency_key=key,
        status="done",
        result=result,
    )
    return result
```

---

## Pytest Fixtures (async + db)

```python
# conftest.py
import asyncio
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.main import app
from app.db.base import Base
from app.db.session import get_session_maker


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def engine() -> AsyncGenerator[AsyncEngine, None]:
    engine = create_async_engine(
        "postgresql+asyncpg://test:test@localhost/test_db",
        poolclass=NullPool,  # avoids a connection reused between tests
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(engine: AsyncEngine) -> AsyncGenerator[AsyncSession, None]:
    """Per-test session with automatic rollback (isolated tests)."""
    connection = await engine.connect()
    transaction = await connection.begin()
    session_maker = get_session_maker(bind=connection)

    async with session_maker() as session:
        yield session

    await transaction.rollback()
    await connection.close()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """HTTP client with a session override to use the same session as the test."""
    from app.api.deps import get_session

    async def _override():
        yield db_session

    app.dependency_overrides[get_session] = _override
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()
```

---

## Structured Logging (human-readable in your head, JSON on the wire)

```python
# app/logging_config.py
import logging
import sys

import structlog


def configure_logging(level: str = "INFO") -> None:
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=level,
    )
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )


# Usage
logger = structlog.get_logger()
logger.info("user.login.success", user_id=user.id, method="password")
```

---

## Python Anti-patterns to Avoid

| Anti-pattern | Problem | Solution |
|---|---|---|
| `except Exception: pass` | Silently swallows bugs | Specific catch + structured log |
| Mutable default args (`def f(x=[])`) | State shared between calls | `def f(x=None): x = x or []` |
| `datetime.now()` sem `tz` | Timezone-naive comparison breaks | Always `datetime.now(tz=UTC)` |
| Loop with `await` on each item | Serial, slow | `asyncio.gather(*[task(x) for x in items])` |
| Pydantic `.dict()` in pydantic v2 | Deprecated, becomes a warning | `.model_dump()` |
| SQLAlchemy pool without `pool_pre_ping` | Dead connection on RDS kills the request | Always `pool_pre_ping=True` |
| `any`/`dict[str, Any]` in a domain model | Zero type safety | Pydantic model or typed dataclass |
| `os.environ['X']` scattered around | Implicit config, hard to test | `Settings` with `pydantic-settings` |
