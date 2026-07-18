"""
JWT token creation and verification.
"""
from datetime import datetime, timedelta, timezone
from typing import Literal

from jose import JWTError, jwt

from backend.core.config import settings

UserRole = Literal["user", "admin"]


def create_access_token(email: str, role: UserRole = "user") -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {"sub": email, "role": role, "exp": expire}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    """
    Returns {"email": str, "role": str} from a valid token.
    Raises JWTError if invalid or expired.
    """
    payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    email = payload.get("sub")
    role  = payload.get("role", "user")
    if not email:
        raise JWTError("Token missing subject")
    return {"email": email, "role": role}
