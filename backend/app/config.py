import logging
import secrets

from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

# Valores que já estiveram no código e por isso são públicos
_INSECURE_SECRET_KEYS = {"", "CHANGE_ME_IN_PRODUCTION"}
INSECURE_PASSWORDS = {"", "admin123"}


class Settings(BaseSettings):
    database_url: str
    whatsapp_token: str
    whatsapp_phone_number_id: str
    whatsapp_app_secret: str
    whatsapp_verify_token: str
    media_storage_path: str = "./media"
    anthropic_api_key: str
    groq_api_key: str = ""
    secret_key: str = ""
    admin_username: str = "admin"
    admin_password: str = ""

    class Config:
        env_file = ".env"


settings = Settings()

if settings.secret_key in _INSECURE_SECRET_KEYS:
    settings.secret_key = secrets.token_urlsafe(48)
    logger.warning("SECRET_KEY não definida: foi gerada uma temporária e as sessões terminam a cada reinício.")
