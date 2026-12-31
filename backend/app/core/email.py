import logging
import smtplib
from email.message import EmailMessage

from .config import Settings

log = logging.getLogger("uvicorn.error")


def send_email(settings: Settings, to: str, subject: str, text: str) -> None:
    """Runs after the answer was sent, so a slow mail server never keeps the user waiting."""
    message = EmailMessage()
    message["From"] = settings.smtp_from or settings.smtp_user
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            server.starttls()
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password.get_secret_value())
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as e:
        log.error("Email: %s", type(e).__name__)
