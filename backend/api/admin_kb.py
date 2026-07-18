"""
api/admin_kb.py
───────────────
Admin-only endpoints for managing the knowledge-base PDF corpus.

Routes (all require Bearer JWT with role="admin"):
  GET    /admin/kb/documents          → list indexed PDFs with metadata
  POST   /admin/kb/documents          → upload a new PDF (auto-reindex)
  DELETE /admin/kb/documents/{name}   → delete a PDF by filename (auto-reindex)
  POST   /admin/kb/reindex            → force full reindex

Role is embedded in the JWT at login/signup and stored in MongoDB.
Seed admin: ragid1701@gmail.com (set via ADMIN_EMAILS in backend/.env).
"""

import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile, status
from jose import JWTError
from pydantic import BaseModel

from backend.core.security import decode_access_token
from backend.knowledge_base.ingest import build_index, PDF_DIR
from backend.knowledge_base.retriever import bust_collection_cache

logger = logging.getLogger("admin_kb")

router = APIRouter(prefix="/admin/kb", tags=["admin-kb"])

MAX_PDF_SIZE_MB = 50
MAX_PDF_BYTES   = MAX_PDF_SIZE_MB * 1024 * 1024


# ── Auth dependency ────────────────────────────────────────────────────────────

def require_admin(authorization: Optional[str] = Header(default=None)) -> str:
    """
    FastAPI dependency — validates JWT and asserts role == 'admin'.
    Returns the admin's email on success, raises 401/403 on failure.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token.")
    token = authorization[len("Bearer "):]
    try:
        claims = decode_access_token(token)
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token.")

    if claims.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required.",
        )
    return claims["email"]


# ── Schemas ────────────────────────────────────────────────────────────────────

class KBDocument(BaseModel):
    name: str           # filename without .pdf extension
    filename: str       # full filename e.g. FAQ.pdf
    size_kb: float
    modified_at: str    # ISO 8601


class KBListResponse(BaseModel):
    documents: list[KBDocument]
    total: int
    indexed_chunks: int


class ReindexResponse(BaseModel):
    message: str
    chunks: int


# ── Helpers ────────────────────────────────────────────────────────────────────

def _list_pdfs() -> list[KBDocument]:
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    docs = []
    for p in sorted(PDF_DIR.glob("*.pdf")):
        stat = p.stat()
        docs.append(KBDocument(
            name=p.stem,
            filename=p.name,
            size_kb=round(stat.st_size / 1024, 1),
            modified_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        ))
    return docs


def _reindex() -> int:
    """Force a full rebuild and bust the retriever cache. Returns chunk count."""
    collection = build_index(force=True)
    bust_collection_cache()
    return collection.count()


# ── Routes ─────────────────────────────────────────────────────────────────────

@router.get("/documents", response_model=KBListResponse)
async def list_documents(admin: str = Depends(require_admin)):
    """Return all PDFs currently in the knowledge base folder."""
    from backend.knowledge_base.retriever import _get_collection  # lazy import
    try:
        count = _get_collection().count()
    except Exception:
        count = 0

    docs = _list_pdfs()
    return KBListResponse(documents=docs, total=len(docs), indexed_chunks=count)


@router.post("/documents", response_model=ReindexResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    admin: str = Depends(require_admin),
):
    """
    Upload a PDF to the knowledge base and trigger a full reindex.
    Replaces any existing file with the same name.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are accepted.",
        )

    content = await file.read()

    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {MAX_PDF_SIZE_MB} MB limit.",
        )

    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    # Sanitise filename: only allow alphanumeric, dash, underscore, dot
    safe_name = "".join(
        c for c in file.filename if c.isalnum() or c in ("-", "_", ".")
    )
    if not safe_name:
        safe_name = "document.pdf"

    dest = PDF_DIR / safe_name
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)
    logger.info("Uploaded %s (%d bytes) by admin %s", safe_name, len(content), admin)

    try:
        chunks = _reindex()
    except Exception as exc:
        logger.error("Reindex failed after upload: %s", exc)
        raise HTTPException(status_code=500, detail=f"Upload saved but reindex failed: {exc}")

    return ReindexResponse(
        message=f"'{safe_name}' uploaded and knowledge base reindexed.",
        chunks=chunks,
    )


@router.delete("/documents/{filename}", response_model=ReindexResponse)
async def delete_document(filename: str, admin: str = Depends(require_admin)):
    """
    Delete a PDF from the knowledge base folder and trigger a full reindex.
    """
    # Sanitise: no path traversal
    if "/" in filename or "\\" in filename or not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Invalid filename.")

    target = PDF_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"'{filename}' not found.")

    target.unlink()
    logger.info("Deleted %s by admin %s", filename, admin)

    try:
        chunks = _reindex()
    except Exception as exc:
        logger.error("Reindex failed after delete: %s", exc)
        raise HTTPException(status_code=500, detail=f"File deleted but reindex failed: {exc}")

    return ReindexResponse(
        message=f"'{filename}' deleted and knowledge base reindexed.",
        chunks=chunks,
    )


@router.post("/reindex", response_model=ReindexResponse)
async def force_reindex(admin: str = Depends(require_admin)):
    """Manually trigger a full reindex of all PDFs in the knowledge base."""
    try:
        chunks = _reindex()
    except Exception as exc:
        logger.error("Manual reindex failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"Reindex failed: {exc}")

    return ReindexResponse(
        message=f"Knowledge base reindexed successfully.",
        chunks=chunks,
    )
