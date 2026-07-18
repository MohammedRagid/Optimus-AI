from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field

UserRole = Literal["user", "admin"]


class SendOtpRequest(BaseModel):
    email: EmailStr


class SendOtpResponse(BaseModel):
    message: str
    expires_in: int  # seconds


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)


class AuthUser(BaseModel):
    email: str
    role: UserRole = "user"
    is_new_user: bool
    created_at: datetime


class VerifyOtpResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUser


# ─── Conversation schemas ─────────────────────────────────────────────────────

class ConversationMessage(BaseModel):
    role: str           # "user" | "model"
    content: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class ConversationSummary(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationDetail(BaseModel):
    id: str
    title: str
    messages: list[ConversationMessage]
    created_at: datetime
    updated_at: datetime
