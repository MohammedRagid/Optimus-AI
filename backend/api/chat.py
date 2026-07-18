"""
Chat endpoint — multi-agent intent routing via Groq, with MongoDB persistence.

Single-intent: routed to one specialist (fast path, unchanged behaviour).
Multi-intent:  fanned out to all relevant agents in parallel via run_agents_parallel(),
               then merged by aggregate_responses() into one coherent reply.

POST /chat/message
  Body: { messages, conversation_id? }
  Auth: Bearer <JWT>  (optional — unauthenticated can chat, no save)
  Returns: { reply, conversation_id, agent, agents }
"""
import logging
import os
from datetime import datetime, timezone
from typing import Optional

from bson import ObjectId
from bson.errors import InvalidId
from groq import Groq
from fastapi import APIRouter, Header, HTTPException
from jose import JWTError
from pydantic import BaseModel

from backend.core.security import decode_access_token
from backend.database.mongo import get_db
from backend.agents.prompts import DEFAULT_AGENT
from backend.agents.router import (
    detect_intents,
    run_agents_parallel,
    aggregate_responses,
)
from backend.knowledge_base.retriever import retrieve_context

logger = logging.getLogger("chat")

router = APIRouter(prefix="/chat", tags=["chat"])

TITLE_PROMPT = (
    "Generate a short 3-6 word title for a support chat that starts with this user message. "
    "Respond with only the title, no quotes, no punctuation at end."
)

MODEL = "llama-3.3-70b-versatile"


# ─── Schemas ─────────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str       # "user" or "model"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    conversation_id: Optional[str] = None


class ChatResponse(BaseModel):
    reply: str
    conversation_id: Optional[str] = None
    agent: str = DEFAULT_AGENT    # primary agent (first in list, for backwards compat)
    agents: list[str] = []        # all agents invoked this turn


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _email_from_header(authorization: Optional[str]) -> Optional[str]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization[len("Bearer "):]
    try:
        return decode_access_token(token)["email"]
    except JWTError:
        return None


def _groq_client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Groq API key not configured.")
    return Groq(api_key=api_key)


def _to_groq_history(messages: list[ChatMessage]) -> list[dict]:
    """Convert client ChatMessage list to Groq role/content dicts (no system)."""
    result = []
    for msg in messages:
        role = "assistant" if msg.role == "model" else "user"
        result.append({"role": role, "content": msg.content})
    return result


async def _generate_title(client: Groq, first_user_message: str) -> str:
    try:
        result = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": TITLE_PROMPT},
                {"role": "user", "content": first_user_message},
            ],
            max_tokens=20,
        )
        return result.choices[0].message.content.strip()[:80] or "Support Chat"
    except Exception:
        words = first_user_message.split()
        return " ".join(words[:6]) if words else "Support Chat"


# ─── Route ───────────────────────────────────────────────────────────────────

@router.post("/message", response_model=ChatResponse)
async def send_message(
    body: ChatRequest,
    authorization: Optional[str] = Header(default=None),
):
    if not body.messages:
        raise HTTPException(status_code=400, detail="No messages provided.")

    email = _email_from_header(authorization)
    client = _groq_client()

    groq_history = _to_groq_history(body.messages)
    latest_user_message = body.messages[-1].content

    # ── Step 1: Detect ALL intents ────────────────────────────────────────────
    agent_labels = detect_intents(client, groq_history)
    logger.info("Routing to agents: %s", agent_labels)

    # ── Step 2: Retrieve KB context (shared across all agents) ────────────────
    kb_context = retrieve_context(latest_user_message, n_results=4)
    if kb_context:
        logger.info("KB context: %d chars for agents=%s", len(kb_context), agent_labels)
    else:
        logger.info("No KB context for agents=%s", agent_labels)

    # ── Step 3: Fan out to all relevant agents (parallel for multi-intent) ────
    if len(agent_labels) == 1:
        # Fast path — single agent, no overhead
        from backend.agents.router import _call_agent_safe
        primary_label = agent_labels[0]
        _, response_text = _call_agent_safe(client, primary_label, groq_history, kb_context)
        if response_text is None:
            raise HTTPException(status_code=502, detail="AI service error.")
        agent_responses: dict[str, str] = {primary_label: response_text}
    else:
        # Multi-agent path — concurrent calls
        agent_responses = await run_agents_parallel(
            client, agent_labels, groq_history, kb_context
        )
        if not agent_responses:
            raise HTTPException(status_code=502, detail="All agents failed.")

    # ── Step 4: Aggregate into one coherent reply ─────────────────────────────
    reply = aggregate_responses(client, latest_user_message, agent_responses)

    primary_agent = next(
        (l for l in agent_labels if l in agent_responses),
        DEFAULT_AGENT,
    )
    active_agents = list(agent_responses.keys())

    # ── Step 5: Persist if authenticated ─────────────────────────────────────
    conversation_id: Optional[str] = None

    if email:
        db = get_db()
        now = datetime.now(timezone.utc)

        new_user_msg = {
            "role": "user",
            "content": latest_user_message,
            "timestamp": now,
        }
        new_ai_msg = {
            "role": "model",
            "content": reply,
            "agent": primary_agent,
            "agents": active_agents,
            "timestamp": now,
        }

        if body.conversation_id:
            try:
                oid = ObjectId(body.conversation_id)
            except InvalidId:
                oid = None

            if oid:
                result = await db.conversations.update_one(
                    {"_id": oid, "user_email": email},
                    {
                        "$push": {"messages": {"$each": [new_user_msg, new_ai_msg]}},
                        "$set": {"updated_at": now},
                    },
                )
                if result.matched_count:
                    conversation_id = body.conversation_id

        if not conversation_id:
            first_text = body.messages[0].content if body.messages else ""
            title = await _generate_title(client, first_text)

            all_messages = []
            for msg in body.messages:
                all_messages.append({
                    "role": msg.role,
                    "content": msg.content,
                    "timestamp": now,
                })
            all_messages.append(new_ai_msg)

            doc = {
                "user_email": email,
                "title": title,
                "messages": all_messages,
                "created_at": now,
                "updated_at": now,
            }
            inserted = await db.conversations.insert_one(doc)
            conversation_id = str(inserted.inserted_id)

    logger.info(
        "agents=%s primary=%s conversation_id=%s",
        active_agents, primary_agent, conversation_id,
    )
    return ChatResponse(
        reply=reply,
        conversation_id=conversation_id,
        agent=primary_agent,
        agents=active_agents,
    )
