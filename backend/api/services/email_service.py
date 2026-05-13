import logging
from email.message import EmailMessage
import aiosmtplib
from backend.core.config import settings

logger = logging.getLogger(__name__)

class EmailService:
    @staticmethod
    async def _send_email(to_email: str, subject: str, html_content: str):
        if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
            logger.warning(
                f"[EMAIL STUB] Would send email to {to_email}. "
                f"Subject: {subject}\nBody: {html_content}\n"
                "SMTP credentials not configured."
            )
            return

        message = EmailMessage()
        message["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
        message["To"] = to_email
        message["Subject"] = subject
        message.add_alternative(html_content, subtype="html")

        try:
            await aiosmtplib.send(
                message,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER,
                password=settings.SMTP_PASSWORD,
                start_tls=True if settings.SMTP_PORT == 587 else False,
                use_tls=True if settings.SMTP_PORT == 465 else False,
            )
            logger.info(f"Email sent successfully to {to_email}")
        except Exception as e:
            logger.error(f"Failed to send email to {to_email}: {e}")
            raise e

    @classmethod
    async def send_verification_email(cls, to_email: str, token: str):
        verification_link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
        subject = "Welcome to INCI Analyzer! Verify your email."
        html_content = f"""
        <html>
            <body>
                <h2>Welcome to INCI Analyzer!</h2>
                <p>Please click the link below to verify your email address:</p>
                <p><a href="{verification_link}">{verification_link}</a></p>
                <p>If you didn't request this, you can safely ignore this email.</p>
            </body>
        </html>
        """
        await cls._send_email(to_email, subject, html_content)

    @classmethod
    async def send_password_reset_email(cls, to_email: str, token: str):
        reset_link = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        subject = "Reset your INCI Analyzer password"
        html_content = f"""
        <html>
            <body>
                <h2>Password Reset Request</h2>
                <p>You requested a password reset. Click the link below to set a new password:</p>
                <p><a href="{reset_link}">{reset_link}</a></p>
                <p>If you didn't request this, you can safely ignore this email.</p>
                <p>This link is valid for 1 hour.</p>
            </body>
        </html>
        """
        await cls._send_email(to_email, subject, html_content)

    @classmethod
    async def send_daily_digest_email(
        cls,
        to_email: str,
        display_name: str,
        saved_analyses_count: int,
    ) -> None:
        """Short daily summary for opted-in users (requires SMTP)."""
        greeting = display_name if display_name else "Здравствуйте"
        base = settings.FRONTEND_URL.rstrip("/")
        subject = "Ваш дайджест INCI Analyzer"
        html_content = f"""
        <html>
            <body>
                <h2>{greeting}!</h2>
                <p>Краткий дайджест: в приложении сохранено <strong>{saved_analyses_count}</strong> анализов состава.</p>
                <p><a href="{base}">Открыть INCI Analyzer</a></p>
                <p style="font-size:12px;color:#666;">Вы получили это письмо, потому что включили уведомления в профиле.
                Отключить их можно в настройках профиля.</p>
            </body>
        </html>
        """
        await cls._send_email(to_email, subject, html_content)


email_service = EmailService()
