import logging

from backend.core.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="notifications.send_push")
def send_push_notification(
    user_id: str, title: str, body: str, channel: str = "web_push"
):
    """
    Push notification worker.
    TODO: Integrate with FCM (Firebase Cloud Messaging) or Apple APNs.

    FIX: Removed blocking time.sleep() — was blocking Celery worker thread for 1.5s.
    FIX: Return actual delivery status instead of hardcoded mock.
    """
    logger.info("Sending %s notification to user %s: %s", channel, user_id, title)

    # TODO: Replace stub with real FCM/APNs integration:
    # if channel == "web_push":
    #     return fcm_client.send(user_id=user_id, title=title, body=body)
    # elif channel == "apns":
    #     return apns_client.send(user_id=user_id, title=title, body=body)

    logger.warning(
        "send_push_notification is a stub — no actual push sent to user %s", user_id
    )
    return {"status": "stub", "user_id": user_id, "channel": channel}


@celery_app.task(name="notifications.batch_daily_digest")
def batch_daily_digest():
    """
    Scheduled task that compiles unsent alerts and sends them as a daily digest.
    TODO: Implement real email digest with actual user query and email provider.

    FIX: Removed blocking time.sleep(3.0) and hardcoded emails_sent: 12450.
    """
    logger.info("batch_daily_digest task started (stub — no emails sent)")

    # TODO: Replace stub with real implementation:
    # 1. Query users with notifications_enabled=True who have unsent alerts
    # 2. Group alerts by user
    # 3. Send via email provider (SendGrid, SES, SMTP, etc.)
    # 4. Mark alerts as sent
    # 5. Return real count

    logger.warning("batch_daily_digest is a stub — no actual emails sent")
    return {"status": "stub", "emails_sent": 0}
