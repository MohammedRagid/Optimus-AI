# Backend — Auth Service (Email OTP)

FastAPI service that powers the "Sign in / Sign up" modal: sends a 6-digit
OTP to the user's email, verifies it, creates the user on first sign-in,
and returns a JWT.

## Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then fill in MongoDB + SMTP values
```

## Run

```bash
# from the project root (one level above backend/)
uvicorn backend.main:app --reload --port 8000
```

The frontend expects this running at `http://localhost:8000`
(set by `NEXT_PUBLIC_API_URL` in the frontend `.env`).

## Testing without a real email account

Leave `DEV_MODE=true` and don't set `SMTP_HOST` — the OTP gets printed in
the terminal running `uvicorn` instead of emailed. Useful for the first
few days while real SMTP credentials are pending. Switch to real email by
setting `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` (e.g. a Gmail App
Password, or a free Mailtrap/SendGrid account).

## Endpoints

### `POST /auth/send-otp`
```json
{ "email": "user@example.com" }
```
→
```json
{ "message": "A 6-digit code was sent to user@example.com.", "expires_in": 300 }
```

### `POST /auth/verify-otp`
```json
{ "email": "user@example.com", "otp": "123456" }
```
→
```json
{
  "access_token": "ey...",
  "token_type": "bearer",
  "user": { "email": "user@example.com", "is_new_user": true, "created_at": "..." }
}
```

## Notes

- OTPs are hashed (SHA-256) before being stored — never stored in plaintext.
- OTPs expire after `OTP_EXPIRE_MINUTES` (default 5) via a MongoDB TTL index.
- Max `OTP_MAX_ATTEMPTS` (default 5) wrong guesses before the code is invalidated.
- Resending is rate-limited by `OTP_RESEND_COOLDOWN_SECONDS` (default 60s).
- First successful OTP verification for an email auto-creates the user
  (`is_new_user: true`); existing users are simply signed in.
