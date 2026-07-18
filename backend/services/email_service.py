"""
Sends the OTP email via real SMTP.

Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD in backend/.env to send real emails.
If SMTP is not configured and DEV_MODE=true, the OTP is printed to the server
console so you can test the full auth flow without email credentials.
Set DEV_MODE=false once SMTP is configured.
"""
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from backend.core.config import settings

logger = logging.getLogger("email_service")
logging.basicConfig(level=logging.INFO)


def _build_message(to_email: str, otp: str) -> MIMEMultipart:
    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"Your Optimus AI verification code is {otp}"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email

    text = f"""Hi,

Your one-time verification code is: {otp}

This code expires in {settings.OTP_EXPIRE_MINUTES} minutes.
If you didn't request this, you can safely ignore this email.
"""

    html = f"""\
<html>
  <body style="font-family: Arial, sans-serif; color: #0a0a0a;">
    <p>Hi,</p>
    <p>Your one-time verification code is:</p>
    <p style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #a855f7;">{otp}</p>
    <p style="color: #737373; font-size: 13px;">
      This code expires in {settings.OTP_EXPIRE_MINUTES} minutes.
      If you didn't request this, you can safely ignore this email.
    </p>
  </body>
</html>
"""

    msg.attach(MIMEText(text, "plain"))
    msg.attach(MIMEText(html, "html"))
    return msg


def send_otp_email(to_email: str, otp: str) -> None:
    smtp_configured = bool(
        settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD
    )

    if not smtp_configured:
        if settings.DEV_MODE:
            # DEV_MODE: log OTP to console so you can test without SMTP
            logger.info("=" * 50)
            logger.info(f"[DEV MODE] OTP for {to_email}: {otp}")
            logger.info("=" * 50)
            return
        raise RuntimeError(
            "SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD "
            "in backend/.env — or set DEV_MODE=true to log codes to the console."
        )

    msg = _build_message(to_email, otp)

    # Strip spaces — Gmail app passwords are shown with spaces but used without
    smtp_password = settings.SMTP_PASSWORD.replace(" ", "")

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
        server.starttls()
        server.login(settings.SMTP_USER, smtp_password)
        server.sendmail(settings.SMTP_FROM_EMAIL, to_email, msg.as_string())

    logger.info(f"OTP email sent to {to_email}")
