"""
Intent Detection Agent — classifies the user's latest message and returns
one or more agent labels for the reply.

Single-intent queries  → one label  (fast path, original behaviour preserved).
Multi-intent queries   → list of labels; chat.py fans out in parallel and the
                         Response Aggregator merges all replies into one answer.
"""
import re
import logging
import json
import asyncio
from concurrent.futures import ThreadPoolExecutor
from groq import Groq

from backend.agents.prompts import (
    INTENT_ROUTER_PROMPT,
    MULTI_INTENT_ROUTER_PROMPT,
    AGGREGATOR_PROMPT,
    AGENT_LABELS,
    INTENT_PRIORITY_ORDER,
    DEFAULT_AGENT,
    build_system_prompt,
)

logger = logging.getLogger("router")

MODEL = "llama-3.3-70b-versatile"

# Shared thread pool for concurrent agent calls
_executor = ThreadPoolExecutor(max_workers=8)


# ─── Label extraction (robust against LLM verbosity) ─────────────────────────

def _extract_labels(raw: str) -> list[str]:
    """
    Extract valid agent labels from raw LLM output using word-boundary regex.

    Works even when the LLM adds explanation text, markdown, or skips commas.
    Deduplicates and sorts by INTENT_PRIORITY_ORDER so high-priority intents
    (escalation, out_of_scope) always come first when present.
    Falls back to [DEFAULT_AGENT] if nothing valid is found.
    """
    text = raw.strip().lower()
    found: list[str] = []
    seen: set[str] = set()

    # Iterate in priority order so the list is naturally sorted
    for label in INTENT_PRIORITY_ORDER:
        if re.search(r"\b" + re.escape(label) + r"\b", text):
            if label not in seen:
                seen.add(label)
                found.append(label)

    if not found:
        logger.warning("No valid labels extracted from %r — falling back to %s", raw, DEFAULT_AGENT)
        return [DEFAULT_AGENT]

    # Escalation and out_of_scope are exclusive — strip everything else
    if "escalation" in found:
        return ["escalation"]
    if "out_of_scope" in found:
        return ["out_of_scope"]

    return found


# ─── Single-intent detection (original, fully preserved) ─────────────────────

def detect_intent(
    client: Groq,
    messages: list[dict],
) -> str:
    """
    Original single-label classifier.  Used directly by any code that hasn't
    been updated yet.  Returns one validated label or DEFAULT_AGENT.
    """
    try:
        result = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": INTENT_ROUTER_PROMPT},
                *messages,
            ],
            max_tokens=10,
            temperature=0,
        )
        raw = result.choices[0].message.content.strip().lower().strip(".,!?\"'")
        if raw in AGENT_LABELS:
            logger.info("Intent detected: %s", raw)
            return raw
        logger.warning("Unexpected label %r — falling back to %s", raw, DEFAULT_AGENT)
        return DEFAULT_AGENT
    except Exception as exc:
        logger.error("Intent detection failed: %s", exc)
        return DEFAULT_AGENT


# ─── Multi-intent detection ───────────────────────────────────────────────────

def detect_intents(
    client: Groq,
    messages: list[dict],
) -> list[str]:
    """
    Multi-label classifier.  Returns a list of 1–3 validated agent labels.

    Uses word-boundary regex extraction so it is robust against any extra
    text the LLM adds around the labels.
    """
    try:
        result = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": MULTI_INTENT_ROUTER_PROMPT},
                *messages,
            ],
            max_tokens=60,      # enough for "billing, technical" + stray words
            temperature=0,
        )
        raw = result.choices[0].message.content
        labels = _extract_labels(raw)
        logger.info("Multi-intent labels: %s  (raw: %r)", labels, raw.strip())
        return labels
    except Exception as exc:
        logger.error("Multi-intent detection failed: %s", exc)
        return [DEFAULT_AGENT]


# ─── Per-agent response generation ───────────────────────────────────────────

def call_agent(
    client: Groq,
    agent_label: str,
    groq_history: list[dict],
    kb_context: str,
) -> str:
    """
    Call one specialist agent and return its response text.
    Raises on Groq error so the caller can handle partial failures.
    """
    system_prompt = build_system_prompt(agent_label, kb_context)
    messages = [{"role": "system", "content": system_prompt}, *groq_history]
    completion = client.chat.completions.create(
        model=MODEL,
        messages=messages,
        max_tokens=800,
    )
    return completion.choices[0].message.content


def _call_agent_safe(
    client: Groq,
    label: str,
    groq_history: list[dict],
    kb_context: str,
) -> tuple[str, str | None]:
    """Wraps call_agent; never raises.  Returns (label, text|None)."""
    try:
        text = call_agent(client, label, groq_history, kb_context)
        logger.info("Agent '%s' responded (%d chars)", label, len(text))
        return label, text
    except Exception as exc:
        logger.error("Agent '%s' failed: %s", label, exc)
        return label, None


# ─── Parallel fan-out ─────────────────────────────────────────────────────────

async def run_agents_parallel(
    client: Groq,
    agent_labels: list[str],
    groq_history: list[dict],
    kb_context: str,
) -> dict[str, str]:
    """
    Run all agents concurrently using asyncio + ThreadPoolExecutor.
    Returns mapping of label → response text (failed agents are excluded).
    """
    loop = asyncio.get_event_loop()
    tasks = [
        loop.run_in_executor(
            _executor,
            _call_agent_safe,
            client,
            label,
            groq_history,
            kb_context,
        )
        for label in agent_labels
    ]
    results: list[tuple[str, str | None]] = await asyncio.gather(*tasks)
    successful = {label: text for label, text in results if text is not None}

    failed = [label for label, text in results if text is None]
    if failed:
        logger.warning("These agents failed and were skipped: %s", failed)

    return successful


# ─── Response Aggregator ──────────────────────────────────────────────────────

def aggregate_responses(
    client: Groq,
    user_query: str,
    agent_responses: dict[str, str],
) -> str:
    """
    Merge multiple specialist responses into one coherent final answer.

    Single-agent fast path: returns the response directly (no extra LLM call).
    Multi-agent path: passes all responses to the Aggregator prompt.
    """
    if len(agent_responses) == 1:
        return next(iter(agent_responses.values()))

    sections = "\n\n".join(
        f"[{label.upper()} SPECIALIST]\n{response}"
        for label, response in agent_responses.items()
    )
    aggregator_user_msg = (
        f"USER QUERY:\n{user_query}\n\n"
        f"SPECIALIST RESPONSES:\n{sections}"
    )

    try:
        result = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": AGGREGATOR_PROMPT},
                {"role": "user", "content": aggregator_user_msg},
            ],
            max_tokens=1024,
        )
        aggregated = result.choices[0].message.content.strip()
        logger.info("Aggregated %d agent responses into one reply", len(agent_responses))
        return aggregated
    except Exception as exc:
        logger.error("Aggregation failed (%s) — returning first agent response", exc)
        return next(iter(agent_responses.values()))
