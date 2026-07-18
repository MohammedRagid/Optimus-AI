"""
Signup endpoints (first-time users only):
  POST /auth/signup/send-otp    -> emails OTP, rejects if account already exists
  POST /auth/signup/verify-otp  -> verifies OTP, creates user, returns JWT
"""
from datetime import datetime, timezone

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

router = APIRouter(prefix="/auth/signup", tags=["signup"])


@router.post("/send-otp", response_model=SendOtpResponse)
async def signup_send_otp(payload: SendOtpRequest):
    db = get_db()
    email = payload.email.lower()

    try:
        existing = await db.users.find_one({"email": email})
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Can't reach database right now. Try again.",
        )

    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account already exists. Please login instead.",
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
        message=f"Signup code sent to {email}.",
        expires_in=settings.OTP_EXPIRE_MINUTES * 60,
    )


@router.post("/verify-otp", response_model=VerifyOtpResponse)
async def signup_verify_otp(payload: VerifyOtpRequest):
    db = get_db()
    email = payload.email.lower()

    try:
        await verify_otp(db, email, payload.otp)

        existing = await db.users.find_one({"email": email})
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Account already exists. Please login instead.",
            )

        now = datetime.now(timezone.utc)
        role = "admin" if email in settings.ADMIN_EMAIL_SET else "user"
        await db.users.insert_one({"email": email, "role": role, "created_at": now})
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Can't reach database right now. Try again.",
        )

    token = create_access_token(email, role=role)

    return VerifyOtpResponse(
        access_token=token,
        user=AuthUser(email=email, role=role, is_new_user=True, created_at=now),
    )
