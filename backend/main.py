"""
FastAPI app entry point.

Run locally:
    uvicorn backend.main:app --reload --port 8000
"""
import logging
import asyncio

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.api.signup import router as signup_router
from backend.api.login import router as login_router
from backend.api.chat import router as chat_router
from backend.api.conversations import router as conversations_router
from backend.api.admin_kb import router as admin_kb_router
from backend.api.analytics import router as analytics_router
from backend.api.account import router as account_router
from backend.api.feedback import router as feedback_router
from backend.core.config import settings
from backend.database.mongo import get_client, init_indexes
from backend.knowledge_base.ingest import build_index

logger = logging.getLogger("main")
logging.basicConfig(level=logging.INFO)

app = FastAPI(title=settings.APP_NAME)

# ── Readiness flag ─────────────────────────────────────────────────────────────
# Set to True only after MongoDB + ChromaDB are confirmed ready.
# Routes that hit these services before ready will get a clean 503 instead of 500.
_ready = False

# Routes that are always available regardless of readiness (health checks, CORS pre-flight)
_ALWAYS_AVAILABLE = {"/", "/health", "/docs", "/openapi.json", "/redoc"}


@app.middleware("http")
async def readiness_gate(request: Request, call_next):
    if not _ready and request.method != "OPTIONS" and request.url.path not in _ALWAYS_AVAILABLE:
        return JSONResponse(
            status_code=503,
            content={
                "detail": "connecting",
                "message": "Optimus AI is starting up — please retry in a moment.",
            },
            headers={"Retry-After": "2"},
        )
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(signup_router)
app.include_router(login_router)
app.include_router(chat_router)
app.include_router(conversations_router)
app.include_router(admin_kb_router)
app.include_router(analytics_router)
app.include_router(account_router)
app.include_router(feedback_router)


@app.on_event("startup")
async def on_startup():
    global _ready

    # ── MongoDB ───────────────────────────────────────────────────────────────
    mongo_ok = False
    for attempt in range(1, 6):
        try:
            await init_indexes()
            logger.info("✅ MongoDB ready.")
            mongo_ok = True
            break
        except Exception as exc:
            logger.warning("⏳ MongoDB not ready (attempt %d/5): %s", attempt, exc)
            await asyncio.sleep(2)

    if not mongo_ok:
        logger.error(
            "❌ MongoDB unreachable after 5 attempts. "
            "Auth and persistence will fail — check MONGODB_URI in backend/.env."
        )

    # ── ChromaDB / Knowledge Base ─────────────────────────────────────────────
    try:
        collection = build_index(force=False)
        logger.info("✅ Knowledge base ready: %d chunks indexed.", collection.count())

        # Warm the retriever's lru_cache NOW so that _get_collection() is already
        # populated before any request arrives.  Without this, the first caller
        # (e.g. /admin/analytics) would trigger a cold SentenceTransformer load
        # concurrently with the still-starting process, causing a 500.
        from backend.knowledge_base.retriever import _get_collection
        _get_collection()   # populates the cache; subsequent calls are free
        logger.info("✅ Retriever cache warmed.")
    except Exception as exc:
        logger.warning(
            "⚠️  ChromaDB not ready at startup (%s). "
            "Chat will work but responses won't be grounded in documentation.",
            exc,
        )

    # ── Groq connectivity check ───────────────────────────────────────────────
    try:
        import os
        from groq import Groq
        key = os.getenv("GROQ_API_KEY", "")
        if key:
            Groq(api_key=key).models.list()
            logger.info("✅ Groq API reachable.")
        else:
            logger.warning("⚠️  GROQ_API_KEY not set.")
    except Exception as exc:
        logger.warning("⚠️  Groq connectivity check failed (%s). Chat may fail.", exc)

    # ── Open gate ─────────────────────────────────────────────────────────────
    _ready = True
    logger.info("🚀 Optimus AI is ready to accept requests.")


@app.get("/")
async def root():
    return {"status": "ok", "service": settings.APP_NAME}


@app.get("/health")
async def health():
    db_status = "unknown"
    try:
        await get_client().admin.command("ping")
        db_status = "connected"
    except Exception as exc:
        db_status = f"unreachable ({exc.__class__.__name__})"
    return {"status": "ready" if _ready else "starting", "database": db_status}
