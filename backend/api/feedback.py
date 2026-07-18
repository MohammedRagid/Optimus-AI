"""
api/feedback.py
───────────────
Saves conversation satisfaction feedback to MongoDB.

POST /feedback
  Body: { conversation_id, feedback_type: "helpful" | "not_helpful" }
  Auth: Bearer JWT (optional — guests can still submit)
  Returns: { ok: true }
"""
import logging
from datetime import datetime, timezone
from typing import Optional, Literal

from fastapi import APIRouter, Header, HTTPException
from jose import JWTError
from pydantic import BaseModel

from backend.core.security import decode_access_token
from backend.database.mongo import get_db

logger = logging.getLogger("feedback")
router = APIRouter(prefix="/feedback", tags=["feedback"])


class FeedbackRequest(BaseModel):
    conversation_id: Optional[str] = None   # None for guest sessions
    feedback_type: Literal["helpful", "not_helpful"]


class FeedbackResponse(BaseModel):
    ok: bool
    feedback_id: str


@router.post("", response_model=FeedbackResponse, status_code=201)
async def submit_feedback(
    body: FeedbackRequest,
    authorization: Optional[str] = Header(default=None),
):
    # Resolve user email from JWT (optional)
    user_email: Optional[str] = None
    if authorization and authorization.startswith("Bearer "):
        try:
            claims = decode_access_token(authorization[7:])
            user_email = claims.get("email")
        except JWTError:
            pass  # guest — proceed without email

    db = get_db()
    doc = {
        "conversation_id": body.conversation_id,
        "user_email":      user_email,
        "feedback_type":   body.feedback_type,
        "created_at":      datetime.now(timezone.utc),
    }

    try:
        result = await db.feedback.insert_one(doc)
    except Exception as exc:
        logger.error("Failed to save feedback: %s", exc)
        raise HTTPException(status_code=500, detail="Could not save feedback.")

    logger.info(
        "Feedback saved: %s | conv=%s | user=%s",
        body.feedback_type, body.conversation_id, user_email,
    )
    return FeedbackResponse(ok=True, feedback_id=str(result.inserted_id))
