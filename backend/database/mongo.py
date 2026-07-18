"""
MongoDB connection via Motor (async driver).

Collections used:
- users           { email, role, created_at }
- otp_codes       { email, otp_hash, expires_at, attempts, created_at }
- conversations   { user_email, title, messages[], created_at, updated_at }
"""
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from backend.core.config import settings

_client: AsyncIOMotorClient | None = None


def get_client() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(
            settings.MONGODB_URI,
            serverSelectionTimeoutMS=5000,
        )
    return _client


def get_db():
    return get_client()[settings.MONGODB_DB_NAME]


async def init_indexes():
    """Call once on app startup. Creates required indexes and seeds admin users."""
    db = get_db()
    await db.users.create_index("email", unique=True)
    await db.users.create_index("role")
    # TTL index: MongoDB auto-deletes OTP docs once expires_at has passed
    await db.otp_codes.create_index("expires_at", expireAfterSeconds=0)
    await db.otp_codes.create_index("email")
    # Conversations: scoped per user, sorted by recency
    await db.conversations.create_index("user_email")
    await db.conversations.create_index([("user_email", 1), ("updated_at", -1)])

    # ── Seed admin users ───────────────────────────────────────────────────────
    for email in settings.ADMIN_EMAIL_SET:
        await db.users.update_one(
            {"email": email},
            {"$setOnInsert": {"email": email, "role": "admin", "created_at": datetime.now(timezone.utc)}},
            upsert=True,
        )
        # Ensure existing users with this email get role promoted to admin
        await db.users.update_one(
            {"email": email, "role": {"$ne": "admin"}},
            {"$set": {"role": "admin"}},
        )

    # ── Backfill: give role="user" to any existing doc missing the field ───────
    await db.users.update_many(
        {"role": {"$exists": False}},
        {"$set": {"role": "user"}},
    )

