"""
knowledge_base/ingest.py
────────────────────────
Reads every PDF in the `pdfs/` folder, splits text into overlapping
chunks, and indexes them into a local ChromaDB collection.

Run once (or whenever the PDF corpus changes):
    python -m backend.knowledge_base.ingest

The ChromaDB data lands in  backend/knowledge_base/chroma_db/
so it persists across server restarts with no external services needed.
"""

import os
import logging
from pathlib import Path

import chromadb
from chromadb.utils import embedding_functions
from pypdf import PdfReader

logger = logging.getLogger("ingest")
logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")

# ── Paths ─────────────────────────────────────────────────────────────────────
BASE_DIR   = Path(__file__).parent
PDF_DIR    = BASE_DIR / "pdfs"
CHROMA_DIR = BASE_DIR / "chroma_db"

# ── Chunking config ───────────────────────────────────────────────────────────
CHUNK_SIZE    = 500   # characters per chunk
CHUNK_OVERLAP = 100   # overlap to preserve context at boundaries

# ── ChromaDB collection name ──────────────────────────────────────────────────
COLLECTION_NAME = "optimusai_kb"


def _extract_text(pdf_path: Path) -> str:
    """Extract all text from a PDF file."""
    reader = PdfReader(str(pdf_path))
    pages = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages.append(text.strip())
    return "\n\n".join(pages)


def _chunk_text(text: str, source: str) -> list[dict]:
    """
    Split text into overlapping chunks.
    Returns list of dicts with keys: id, text, source.
    """
    chunks = []
    start = 0
    idx = 0
    while start < len(text):
        end = min(start + CHUNK_SIZE, len(text))
        chunk = text[start:end].strip()
        if chunk:
            chunks.append({
                "id":     f"{source}__chunk_{idx}",
                "text":   chunk,
                "source": source,
            })
            idx += 1
        start += CHUNK_SIZE - CHUNK_OVERLAP
    return chunks


def build_index(force: bool = False) -> chromadb.Collection:
    """
    Build (or load) the ChromaDB collection.

    Args:
        force: if True, drop and rebuild the collection from scratch.

    Returns the ChromaDB collection.
    """
    CHROMA_DIR.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(path=str(CHROMA_DIR))

    # Use the built-in sentence-transformers embedding (all-MiniLM-L6-v2)
    # No API key required; runs locally via sentence-transformers.
    ef = embedding_functions.SentenceTransformerEmbeddingFunction(
        model_name="all-MiniLM-L6-v2"
    )

    # Drop collection on force rebuild
    if force:
        try:
            client.delete_collection(COLLECTION_NAME)
            logger.info("Dropped existing collection '%s'.", COLLECTION_NAME)
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=ef,
        metadata={"hnsw:space": "cosine"},
    )

    # If already populated and not forcing, skip re-ingestion
    if collection.count() > 0 and not force:
        logger.info(
            "Collection '%s' already has %d chunks — skipping ingest. "
            "Pass force=True to rebuild.",
            COLLECTION_NAME,
            collection.count(),
        )
        return collection

    # ── Ingest PDFs ───────────────────────────────────────────────────────────
    pdf_files = sorted(PDF_DIR.glob("*.pdf"))
    if not pdf_files:
        logger.warning("No PDFs found in %s", PDF_DIR)
        return collection

    all_ids, all_texts, all_metas = [], [], []

    for pdf_path in pdf_files:
        source = pdf_path.stem          # e.g. "FAQ", "Pricing"
        logger.info("Processing %s …", pdf_path.name)

        raw_text = _extract_text(pdf_path)
        if not raw_text.strip():
            logger.warning("  ↳ No extractable text, skipping.")
            continue

        chunks = _chunk_text(raw_text, source)
        logger.info("  ↳ %d chunks", len(chunks))

        for c in chunks:
            all_ids.append(c["id"])
            all_texts.append(c["text"])
            all_metas.append({"source": c["source"]})

    if all_ids:
        # Upsert in batches of 100 to stay within ChromaDB limits
        batch = 100
        for i in range(0, len(all_ids), batch):
            collection.upsert(
                ids=all_ids[i : i + batch],
                documents=all_texts[i : i + batch],
                metadatas=all_metas[i : i + batch],
            )
        logger.info(
            "✅ Indexed %d total chunks across %d PDFs.",
            len(all_ids),
            len(pdf_files),
        )
    else:
        logger.warning("No chunks produced — check PDF content.")

    return collection


if __name__ == "__main__":
    build_index(force=True)
