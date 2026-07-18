"""
knowledge_base/retriever.py
────────────────────────────
Singleton wrapper around the ChromaDB collection.

Usage:
    from backend.knowledge_base.retriever import retrieve_context

    context = retrieve_context("What is the refund policy?", n_results=4)
    # Returns a formatted string ready to inject into a system prompt.
"""

import logging
from functools import lru_cache
from pathlib import Path

import chromadb
from chromadb.utils import embedding_functions

logger = logging.getLogger("retriever")

CHROMA_DIR      = Path(__file__).parent / "chroma_db"
COLLECTION_NAME = "optimusai_kb"

# Maximum characters per chunk shown in context to keep prompt size sane
MAX_CHUNK_CHARS = 600


@lru_cache(maxsize=1)
def _get_collection() -> chromadb.Collection:
    """
    Load the persisted ChromaDB collection once per process lifetime.
    The @lru_cache ensures this is only done once regardless of how many
    requests come in.
    """
    if not CHROMA_DIR.exists():
        raise RuntimeError(
            f"ChromaDB store not found at {CHROMA_DIR}. "
            "Run:  python -m backend.knowledge_base.ingest"
        )

    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    ef = embedding_functions.SentenceTransformerEmbeddingFunction(
        model_name="all-MiniLM-L6-v2"
    )
    collection = client.get_collection(
        name=COLLECTION_NAME,
        embedding_function=ef,
    )

    count = collection.count()
    if count == 0:
        logger.warning(
            "ChromaDB collection '%s' is empty. "
            "Run:  python -m backend.knowledge_base.ingest",
            COLLECTION_NAME,
        )
    else:
        logger.info("ChromaDB collection loaded: %d chunks ready.", count)

    return collection


def get_kb_status() -> dict:
    """
    Return ChromaDB status WITHOUT triggering initialization.

    Safe to call at any time — including before startup has finished.
    Never loads the embedding model or opens ChromaDB.

    Returns a dict with keys:
        state:  "ready" | "empty" | "not_initialized" | "unavailable"
        count:  int  (chunk count, 0 when unknown)
    """
    # _get_collection is an lru_cache — check the cache info to see if it has
    # been populated yet without calling the function.
    if _get_collection.cache_info().currsize == 0:
        # Cache miss → not yet initialized during this process lifetime.
        # Check whether the chroma_db directory exists so we can distinguish
        # "never built" from "startup still in progress".
        if CHROMA_DIR.exists():
            return {"state": "not_initialized", "count": 0}
        return {"state": "unavailable", "count": 0}

    # Cache hit → collection object is already in memory; safe to use.
    try:
        col = _get_collection()
        n = col.count()
        return {"state": "ready" if n > 0 else "empty", "count": n}
    except Exception as exc:
        logger.warning("get_kb_status: collection call failed: %s", exc)
        return {"state": "unavailable", "count": 0}


def bust_collection_cache() -> None:
    """
    Invalidate the cached ChromaDB collection handle.
    Call this after re-indexing so the next request picks up the fresh collection.
    """
    _get_collection.cache_clear()


def retrieve_context(query: str, n_results: int = 4) -> str:
    """
    Semantic search over the knowledge base.

    Args:
        query:     The user's question (plain text).
        n_results: Number of top chunks to return (default 4).

    Returns:
        A formatted string with the retrieved passages, ready to be
        appended to a system prompt.  Returns an empty string if the
        KB is unavailable or no results are found.
    """
    try:
        collection = _get_collection()
    except RuntimeError as exc:
        logger.error("KB unavailable: %s", exc)
        return ""

    try:
        results = collection.query(
            query_texts=[query],
            n_results=n_results,
            include=["documents", "metadatas", "distances"],
        )
    except Exception as exc:
        logger.error("ChromaDB query failed: %s", exc)
        return ""

    docs      = results.get("documents", [[]])[0]
    metas     = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    if not docs:
        return ""

    # Filter out very low-relevance chunks (cosine distance > 0.75)
    DISTANCE_THRESHOLD = 0.75
    passages = []
    for doc, meta, dist in zip(docs, metas, distances):
        if dist > DISTANCE_THRESHOLD:
            continue
        source = meta.get("source", "Unknown")
        text   = doc[:MAX_CHUNK_CHARS].strip()
        passages.append(f"[Source: {source}]\n{text}")

    if not passages:
        return ""

    header = (
        "## Relevant Knowledge Base Context\n"
        "The following excerpts were retrieved from Optimus AI's official documentation. "
        "Use them to ground your answer. Do not contradict them.\n\n"
    )
    return header + "\n\n---\n\n".join(passages)
