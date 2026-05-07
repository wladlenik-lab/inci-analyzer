from celery import Celery
from pydantic_settings import BaseSettings

class CelerySettings(BaseSettings):
    RABBITMQ_URL: str = "amqp://guest:guest@rabbitmq:5672//"
    REDIS_URL: str = "redis://redis:6379/1"

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = CelerySettings()

# Initialize Celery app
celery_app = Celery(
    "inci_worker",
    broker=settings.RABBITMQ_URL,
    backend=settings.REDIS_URL
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_routes={
        "notifications.*": {"queue": "notifications_queue"},
    },
)
