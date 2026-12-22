import logging
import secrets
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

# Valores que já estiveram no código e por isso são públicos
_INSECURE_SECRET_KEYS = {"", "CHANGE_ME_IN_PRODUCTION"}
INSECURE_PASSWORDS = {"", "admin123"}


class Settings(BaseSettings):
    database_url: str
    # "cloud" = API oficial da Meta; "evolution" = Evolution API (não oficial)
    whatsapp_provider: Literal["cloud", "evolution"] = "cloud"
    # obrigatórias com whatsapp_provider=cloud
    whatsapp_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    whatsapp_app_secret: str | None = None
    whatsapp_verify_token: str | None = None
    # obrigatórias com whatsapp_provider=evolution
    evolution_api_url: str = "http://evolution:8080"
    evolution_api_key: str = ""
    evolution_instance: str = "wfinance"
    evolution_webhook_url: str = "http://wfinance-backend:8000/webhook/evolution"
    evolution_webhook_token: str = ""
    media_storage_path: str = "./media"
    anthropic_api_key: str
    groq_api_key: str = ""
    secret_key: str = ""
    admin_username: str = "admin"
    admin_password: str = ""

    @model_validator(mode="after")
    def _check_provider(self):
        if self.whatsapp_provider == "cloud":
            names = ("whatsapp_token", "whatsapp_phone_number_id", "whatsapp_app_secret", "whatsapp_verify_token")
            missing = [n.upper() for n in names if getattr(self, n) is None]
        else:
            names = ("evolution_api_key", "evolution_webhook_token")
            missing = [n.upper() for n in names if not getattr(self, n)]
        if missing:
            raise ValueError(f"Faltam variáveis para WHATSAPP_PROVIDER={self.whatsapp_provider}: {', '.join(missing)}")
        return self

    class Config:
        env_file = ".env"


settings = Settings()

if settings.secret_key in _INSECURE_SECRET_KEYS:
    settings.secret_key = secrets.token_urlsafe(48)
    logger.warning("SECRET_KEY não definida: foi gerada uma temporária e as sessões terminam a cada reinício.")
