"""Cria a instância na Evolution API e aponta o webhook para o WFinance.

Uso: python -m app.evolution_setup   (pode repetir-se sem problema)
"""
import asyncio

from app.config import settings
from app.services import evolution


async def main() -> None:
    name = settings.evolution_instance
    instances = await evolution.request("GET", "/instance/fetchInstances")
    if any(i.get("name") == name for i in instances):
        print(f"Instância '{name}' já existe.")
    else:
        await evolution.request("POST", "/instance/create", {"instanceName": name, "integration": "WHATSAPP-BAILEYS"})
        print(f"Instância '{name}' criada.")

    await evolution.request("POST", f"/webhook/set/{name}", {"webhook": {
        "enabled": True,
        "url": settings.evolution_webhook_url,
        "headers": {"Authorization": f"Bearer {settings.evolution_webhook_token}"},
        "byEvents": False,
        "base64": False,
        "events": ["MESSAGES_UPSERT", "MESSAGES_UPDATE"],
    }})
    print("Webhook configurado.")

    state = await evolution.request("GET", f"/instance/connectionState/{name}")
    if state["instance"]["state"] == "open":
        print("WhatsApp ligado.")
    else:
        print("Falta ler o código QR: ver o guia, secção 'Ligar o WhatsApp'.")


if __name__ == "__main__":
    asyncio.run(main())
