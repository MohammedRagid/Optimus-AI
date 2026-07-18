"""
api/analytics.py
────────────────
Admin-only analytics endpoint.

  GET /admin/analytics   → aggregated platform stats

Requires Bearer JWT with role="admin".
"""
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, status
from jose import JWTError
from pydantic import BaseModel

from backend.core.security import decode_access_token
from backend.database.mongo import get_db

logger = logging.getLogger("analytics")
router = APIRouter(prefix="/admin", tags=["admin-analytics"])


# ── Auth dependency ────────────────────────────────────────────────────────────

def _require_admin(authorization: Optional[str] = None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token.")
    try:
        claims = decode_access_token(authorization[7:])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token.")
    if claims.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required.")
    return claims["email"]


# ── Schemas ────────────────────────────────────────────────────────────────────

class AgentStat(BaseModel):
    agent: str
    count: int

class RecentActivity(BaseModel):
    type: str        # "conversation" | "user"
    label: str
    time: str        # ISO

class SystemHealth(BaseModel):
    mongodb: str     # "connected" | "error"
    chromadb: str    # "ready:{n}" | "empty" | "unavailable"
    kb_documents: int

class SatisfactionScore(BaseModel):
    helpful: int
    not_helpful: int
    total: int
    score_pct: float   # helpful / total * 100, or 0 if no feedback

class AnalyticsResponse(BaseModel):
    total_users: int
    total_conversations: int
    total_messages: int
    conversations_last_7d: int
    conversations_last_30d: int
    agent_distribution: list[AgentStat]
    recent_activity: list[RecentActivity]
    system_health: SystemHealth
    satisfaction: SatisfactionScore


# ── Route ──────────────────────────────────────────────────────────────────────

@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(authorization: Optional[str] = Header(default=None)):
    _require_admin(authorization)
    db = get_db()

    now = datetime.now(timezone.utc)
    d7  = now - timedelta(days=7)
    d30 = now - timedelta(days=30)

    # ── User count ─────────────────────────────────────────────────────────────
    try:
        total_users = await db.users.count_documents({})
    except Exception:
        total_users = 0

    # ── Conversation counts ────────────────────────────────────────────────────
    try:
        total_conversations = await db.conversations.count_documents({})
        convs_7d  = await db.conversations.count_documents({"created_at": {"$gte": d7}})
        convs_30d = await db.conversations.count_documents({"created_at": {"$gte": d30}})
    except Exception:
        total_conversations = convs_7d = convs_30d = 0

    # ── Total messages (sum of messages array lengths) ─────────────────────────
    try:
        pipeline = [{"$project": {"msg_count": {"$size": {"$ifNull": ["$messages", []]}}}},
                    {"$group": {"_id": None, "total": {"$sum": "$msg_count"}}}]
        result = await db.conversations.aggregate(pipeline).to_list(1)
        total_messages = result[0]["total"] if result else 0
    except Exception:
        total_messages = 0

    # ── Agent distribution (count agent field on model messages) ──────────────
    try:
        pipeline = [
            {"$unwind": "$messages"},
            {"$match": {"messages.role": "model", "messages.agent": {"$exists": True, "$ne": None}}},
            {"$group": {"_id": "$messages.agent", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
        ]
        agent_docs = await db.conversations.aggregate(pipeline).to_list(20)
        agent_dist = [AgentStat(agent=d["_id"], count=d["count"]) for d in agent_docs]
    except Exception:
        agent_dist = []

    # ── Recent activity (last 10 conversations + last 5 users) ────────────────
    recent: list[RecentActivity] = []
    try:
        async for doc in db.conversations.find({}, {"title": 1, "updated_at": 1, "user_email": 1})\
                                          .sort("updated_at", -1).limit(8):
            recent.append(RecentActivity(
                type="conversation",
                label=f"{doc.get('title','Untitled')} — {doc.get('user_email','?')}",
                time=doc["updated_at"].isoformat(),
            ))
        async for doc in db.users.find({}, {"email": 1, "created_at": 1})\
                                   .sort("created_at", -1).limit(4):
            recent.append(RecentActivity(
                type="user",
                label=f"New user: {doc['email']}",
                time=doc["created_at"].isoformat(),
            ))
        recent.sort(key=lambda x: x.time, reverse=True)
        recent = recent[:10]
    except Exception:
        pass

    # ── Satisfaction score (feedback collection) ───────────────────────────────
    try:
        helpful_count     = await db.feedback.count_documents({"feedback_type": "helpful"})
        not_helpful_count = await db.feedback.count_documents({"feedback_type": "not_helpful"})
        total_feedback    = helpful_count + not_helpful_count
        score_pct         = round((helpful_count / total_feedback * 100), 1) if total_feedback else 0.0
        satisfaction = SatisfactionScore(
            helpful=helpful_count,
            not_helpful=not_helpful_count,
            total=total_feedback,
            score_pct=score_pct,
        )
    except Exception:
        satisfaction = SatisfactionScore(helpful=0, not_helpful=0, total=0, score_pct=0.0)

    # ── System health ──────────────────────────────────────────────────────────
    # MongoDB
    mongo_status = "connected"
    try:
        await db.client.admin.command("ping")
    except Exception as exc:
        mongo_status = f"error: {exc.__class__.__name__}"

    # ChromaDB — use get_kb_status() which NEVER triggers a cold initialization.
    # Calling _get_collection() directly here caused a 500 during the first ~60 s
    # after startup because the embedding model was still loading in on_startup.
    from backend.knowledge_base.retriever import get_kb_status
    from backend.knowledge_base.ingest import PDF_DIR
    kb_info = get_kb_status()
    chroma_status = kb_info["state"]   # "ready" | "empty" | "not_initialized" | "unavailable"
    kb_docs = len(list(PDF_DIR.glob("*.pdf")))

    return AnalyticsResponse(
        total_users=total_users,
        total_conversations=total_conversations,
        total_messages=total_messages,
        conversations_last_7d=convs_7d,
        conversations_last_30d=convs_30d,
        agent_distribution=agent_dist,
        recent_activity=recent,
        system_health=SystemHealth(
            mongodb=mongo_status,
            chromadb=chroma_status,
            kb_documents=kb_docs,
        ),
        satisfaction=satisfaction,
    )
