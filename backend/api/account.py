"""
api/account.py
──────────────
Authenticated user account stats.

  GET /account/stats   → conversation count, message count, join date
"""
from datetime import timezone
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, status
from jose import JWTError
from pydantic import BaseModel

from backend.core.security import decode_access_token
from backend.database.mongo import get_db

router = APIRouter(prefix="/account", tags=["account"])


def _get_claims(authorization: Optional[str]) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token.")
    try:
        return decode_access_token(authorization[7:])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token.")


class AgentUsage(BaseModel):
    agent: str
    count: int

class SatisfactionScore(BaseModel):
    helpful: int
    not_helpful: int
    total: int
    score_pct: int

class AccountStats(BaseModel):
    email: str
    role: str
    joined: str
    total_conversations: int
    total_messages: int
    conversations_this_week: int
    agent_distribution: list[AgentUsage]
    satisfaction: SatisfactionScore


@router.get("/stats", response_model=AccountStats)
async def get_account_stats(authorization: Optional[str] = Header(default=None)):
    claims = _get_claims(authorization)
    email  = claims["email"]
    role   = claims.get("role", "user")
    db     = get_db()

    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    joined = user.get("created_at")
    if joined and joined.tzinfo is None:
        joined = joined.replace(tzinfo=timezone.utc)

    from datetime import datetime, timedelta
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    try:
        total_convs = await db.conversations.count_documents({"user_email": email})
        week_convs  = await db.conversations.count_documents({"user_email": email, "created_at": {"$gte": week_ago}})
        pipeline = [
            {"$match": {"user_email": email}},
            {"$project": {"msg_count": {"$size": {"$ifNull": ["$messages", []]}}}},
            {"$group": {"_id": None, "total": {"$sum": "$msg_count"}}},
        ]
        result = await db.conversations.aggregate(pipeline).to_list(1)
        total_msgs = result[0]["total"] if result else 0

        agent_pipeline = [
            {"$match": {"user_email": email}},
            {"$unwind": "$messages"},
            {"$match": {"messages.role": "model", "messages.agent": {"$exists": True, "$ne": None}}},
            {"$group": {"_id": "$messages.agent", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
        ]
        agent_docs = await db.conversations.aggregate(agent_pipeline).to_list(20)
        agent_dist = [AgentUsage(agent=d["_id"], count=d["count"]) for d in agent_docs]

        # Satisfaction: feedback tied to this user's conversations
        helpful     = await db.feedback.count_documents({"user_email": email, "feedback_type": "helpful"})
        not_helpful = await db.feedback.count_documents({"user_email": email, "feedback_type": "not_helpful"})
        total_fb    = helpful + not_helpful
        score_pct   = round(helpful / total_fb * 100) if total_fb else 0
        satisfaction = SatisfactionScore(helpful=helpful, not_helpful=not_helpful, total=total_fb, score_pct=score_pct)
    except Exception:
        total_convs = week_convs = total_msgs = 0
        agent_dist = []
        satisfaction = SatisfactionScore(helpful=0, not_helpful=0, total=0, score_pct=0)

    return AccountStats(
        email=email,
        role=role,
        joined=joined.isoformat() if joined else now.isoformat(),
        total_conversations=total_convs,
        total_messages=total_msgs,
        conversations_this_week=week_convs,
        agent_distribution=agent_dist,
        satisfaction=satisfaction,
    )
