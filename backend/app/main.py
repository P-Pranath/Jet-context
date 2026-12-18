"""FastAPI application entry point — assembles all routes, middleware, and lifecycle hooks."""
import logging
import os
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import health, query, upload, account
from app.core.config import get_settings

# ─── Logging ────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("jetcontext")

settings = get_settings()


# ─── Lifecycle ──────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle hooks."""
    os.makedirs(settings.upload_dir, exist_ok=True)
    logger.info("JetContext API starting on port %s", settings.port)
    logger.info("Max Upload: %sMB | Cache TTL: %ss", settings.max_upload_mb, settings.cache_ttl_seconds)

    # ── Diagnostic: log DATABASE_URL components ──
    from urllib.parse import urlparse
    parsed = urlparse(settings.database_url)
    logger.info("DB DIAGNOSTIC: scheme=%s user=%s host=%s port=%s dbname=%s",
                parsed.scheme, parsed.username, parsed.hostname, parsed.port, parsed.path)

    # ── Diagnostic: test DB connection ──
    try:
        from sqlalchemy import text
        from app.core.database import async_session_factory
        async with async_session_factory() as session:
            await session.execute(text("SELECT 1"))
            logger.info("DB DIAGNOSTIC: Connection successful!")
    except Exception as exc:
        logger.error("DB DIAGNOSTIC: Connection FAILED: %s: %s", type(exc).__name__, exc)

    yield
    logger.info("JetContext API shutting down")


# ─── App ────────────────────────────────────────────────────────
app = FastAPI(
    title="JetContext API",
    description="High-performance AI acceleration layer for large CSV datasets.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ─── CORS ───────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Global Exception Handler ──────────────────────────────────
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )


# ─── Rate Limiting Middleware (Simple per-IP) ───────────────────
_rate_limit_store: dict[str, list[float]] = {}


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    import time

    if request.url.path.startswith("/docs") or request.url.path.startswith("/openapi") or request.url.path == "/health":
        return await call_next(request)

    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window = 60.0

    if client_ip not in _rate_limit_store:
        _rate_limit_store[client_ip] = []

    # Clean old entries
    _rate_limit_store[client_ip] = [t for t in _rate_limit_store[client_ip] if now - t < window]

    if len(_rate_limit_store[client_ip]) >= settings.rate_limit_per_minute:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Rate limit exceeded. Try again later."},
        )

    _rate_limit_store[client_ip].append(now)
    return await call_next(request)


# ─── Routes ─────────────────────────────────────────────────────
app.include_router(health.router)
app.include_router(upload.router)
app.include_router(query.router)
app.include_router(account.router)


@app.get("/", include_in_schema=False)
async def root():
    return {"message": "JetContext API", "docs": "/docs"}
