"""
Conversations CRUD — all routes require a valid JWT.

GET  /conversations            → list user's conversations (newest first)
GET  /conversations/{id}       → full conversation with messages
POST /conversations            → create a new empty conversation
DELETE /conversations/{id}     → delete a conversation
"""
import logging
from datetime import datetime

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Header
from jose import JWTError

from backend.core.security import decode_access_token
from backend.database.mongo import get_db
from backend.models.schemas import ConversationSummary, ConversationDetail

logger = logging.getLogger("conversations")
router = APIRouter(prefix="/conversations", tags=["conversations"])


# ─── Auth dependency ──────────────────────────────────────────────────────────

def _get_email(authorization: str = Header(...)) -> str:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header.")
    token = authorization[len("Bearer "):]
    try:
        return decode_access_token(token)["email"]
    except JWTError:
        raise HTTPException(status_code=401, detail="Token invalid or expired.")


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _oid(conversation_id: str) -> ObjectId:
    try:
        return ObjectId(conversation_id)
    except InvalidId:
        raise HTTPException(status_code=404, detail="Conversation not found.")


def _to_summary(doc: dict) -> ConversationSummary:
    return ConversationSummary(
        id=str(doc["_id"]),
        title=doc.get("title", "Untitled"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _to_detail(doc: dict) -> ConversationDetail:
    return ConversationDetail(
        id=str(doc["_id"]),
        title=doc.get("title", "Untitled"),
        messages=doc.get("messages", []),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.get("", response_model=list[ConversationSummary])
async def list_conversations(email: str = Depends(_get_email)):
    db = get_db()
    cursor = db.conversations.find(
        {"user_email": email},
        {"messages": 0}          # exclude message bodies for the list
    ).sort("updated_at", -1).limit(100)
    return [_to_summary(doc) async for doc in cursor]


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(conversation_id: str, email: str = Depends(_get_email)):
    db = get_db()
    doc = await db.conversations.find_one(
        {"_id": _oid(conversation_id), "user_email": email}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return _to_detail(doc)


@router.delete("/{conversation_id}", status_code=204)
async def delete_conversation(conversation_id: str, email: str = Depends(_get_email)):
    db = get_db()
    result = await db.conversations.delete_one(
        {"_id": _oid(conversation_id), "user_email": email}
    )
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found.")
