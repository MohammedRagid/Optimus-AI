"""
OTP lifecycle: generate -> store (hashed) -> verify -> consume.
"""
import hashlib
import random
import string
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status

from backend.core.config import settings


def _hash_otp(otp: str) -> str:
    return hashlib.sha256(otp.encode()).hexdigest()


def _generate_otp() -> str:
    return "".join(random.choices(string.digits, k=settings.OTP_LENGTH))


async def create_and_store_otp(db, email: str) -> str:
    """
    Generates a fresh OTP, enforces the resend cooldown, and stores the
    hashed OTP (replacing any previous one for this email).
    Returns the plaintext OTP so the caller can email it.
    """
    existing = await db.otp_codes.find_one({"email": email})
    now = datetime.now(timezone.utc)

    if existing:
        created_at = existing["created_at"]
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        elapsed = (now - created_at).total_seconds()
        if elapsed < settings.OTP_RESEND_COOLDOWN_SECONDS:
            wait = int(settings.OTP_RESEND_COOLDOWN_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait}s before requesting another code.",
            )

    otp = _generate_otp()
    expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)

    await db.otp_codes.update_one(
        {"email": email},
        {
            "$set": {
                "email": email,
                "otp_hash": _hash_otp(otp),
                "created_at": now,
                "expires_at": expires_at,
                "attempts": 0,
            }
        },
        upsert=True,
    )
    return otp


async def verify_otp(db, email: str, otp: str) -> bool:
    """
    Validates the OTP. Raises HTTPException on failure (expired / wrong /
    too many attempts). Deletes the OTP record once verified successfully.
    """
    record = await db.otp_codes.find_one({"email": email})
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active code for this email. Please request a new one.",
        )

    if record["attempts"] >= settings.OTP_MAX_ATTEMPTS:
        await db.otp_codes.delete_one({"email": email})
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts. Please request a new code.",
        )

    expires_at = record["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > expires_at:
        await db.otp_codes.delete_one({"email": email})
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This code has expired. Please request a new one.",
        )

    if record["otp_hash"] != _hash_otp(otp):
        await db.otp_codes.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="That code is incorrect.",
        )

    await db.otp_codes.delete_one({"email": email})
    return True
