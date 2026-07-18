"""
Login endpoints (existing users only):
  POST /auth/login/send-otp    -> emails OTP, rejects if no account exists
  POST /auth/login/verify-otp  -> verifies OTP, returns JWT
"""
from datetime import timezone

from fastapi import APIRouter, HTTPException, status
from pymongo.errors import PyMongoError

from backend.core.config import settings
from backend.core.security import create_access_token
from backend.database.mongo import get_db
from backend.models.schemas import (
    AuthUser,
    SendOtpRequest,
    SendOtpResponse,
    VerifyOtpRequest,
    VerifyOtpResponse,
)
from backend.services.email_service import send_otp_email
from backend.services.otp_service import create_and_store_otp, verify_otp

router = APIRouter(prefix="/auth/login", tags=["login"])


@router.post("/send-otp", response_model=SendOtpResponse)
async def login_send_otp(payload: SendOtpRequest):
    db = get_db()
    email = payload.email.lower()

    try:
        existing = await db.users.find_one({"email": email})
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Can't reach database right now. Try again.",
        )

    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found. Please sign up first.",
        )

    try:
        otp = await create_and_store_otp(db, email)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Can't reach database right now. Try again.",
        )

    try:
        send_otp_email(email, otp)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not send email. {exc}",
        )

    return SendOtpResponse(
        message=f"Login code sent to {email}.",
        expires_in=settings.OTP_EXPIRE_MINUTES * 60,
    )


@router.post("/verify-otp", response_model=VerifyOtpResponse)
async def login_verify_otp(payload: VerifyOtpRequest):
    db = get_db()
    email = payload.email.lower()

    try:
        await verify_otp(db, email, payload.otp)

        existing = await db.users.find_one({"email": email})
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found. Please sign up first.",
            )

        created_at = existing["created_at"]
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)

        # Role: stored in DB; fall back to "admin" for seed emails if field missing
        role = existing.get("role") or (
            "admin" if email in settings.ADMIN_EMAIL_SET else "user"
        )
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Can't reach database right now. Try again.",
        )

    token = create_access_token(email, role=role)

    return VerifyOtpResponse(
        access_token=token,
        user=AuthUser(email=email, role=role, is_new_user=False, created_at=created_at),
    )
