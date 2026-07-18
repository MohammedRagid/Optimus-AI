"""
Centralized app configuration, loaded from environment variables (.env).
"""
import os
from pathlib import Path
from dotenv import load_dotenv

# Load backend/.env first (takes priority), then fall back to root .env
_backend_env = Path(__file__).resolve().parents[1] / ".env"
_root_env = Path(__file__).resolve().parents[2] / ".env"

if _backend_env.exists():
    load_dotenv(_backend_env, override=True)
elif _root_env.exists():
    load_dotenv(_root_env, override=True)
else:
    load_dotenv()


class Settings:
    # --- General ---
    APP_NAME: str = "Multi-Agent AI Customer Support — Auth Service"
    ENV: str = os.getenv("ENV", "development")
    DEV_MODE: bool = os.getenv("DEV_MODE", "false").lower() == "true"

    # --- CORS ---
    FRONTEND_ORIGIN: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000")

    @property
    def FRONTEND_ORIGINS(self) -> list[str]:
        return [o.strip() for o in self.FRONTEND_ORIGIN.split(",") if o.strip()]

    # --- MongoDB ---
    MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "customer_support_ai")

    # --- JWT ---
    JWT_SECRET: str = os.getenv("JWT_SECRET", "change-this-secret-in-production")
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))  # 24h

    # --- OTP ---
    OTP_LENGTH: int = 6
    OTP_EXPIRE_MINUTES: int = int(os.getenv("OTP_EXPIRE_MINUTES", "5"))
    OTP_MAX_ATTEMPTS: int = int(os.getenv("OTP_MAX_ATTEMPTS", "5"))
    OTP_RESEND_COOLDOWN_SECONDS: int = int(os.getenv("OTP_RESEND_COOLDOWN_SECONDS", "60"))

    # --- SMTP (email sending) ---
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "support@techmart-electronics.com")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "TechMart Support")

    # --- Admin ---
    ADMIN_EMAILS: str = os.getenv("ADMIN_EMAILS", "")

    @property
    def ADMIN_EMAIL_SET(self) -> set[str]:
        """Comma-separated list of emails with admin access."""
        return {e.strip().lower() for e in self.ADMIN_EMAILS.split(",") if e.strip()}


settings = Settings()
