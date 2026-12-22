"""Cliente da Evolution API (ligação não oficial ao WhatsApp por código QR)."""
import base64
from typing import Any

import httpx

from app.config import settings

_TIMEOUT = httpx.Timeout(30.0)


class EvolutionError(RuntimeError):
    pass


async def request(method: str, path: str, json: dict[str, Any] | None = None) -> Any:
    url = f"{settings.evolution_api_url.rstrip('/')}{path}"
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.request(method, url, json=json, headers={"apikey": settings.evolution_api_key})
            resp.raise_for_status()
            return resp.json()
    except httpx.HTTPStatusError as exc:
        raise EvolutionError(f"Evolution API: {exc.response.status_code} {exc.response.text[:200]}") from exc
    except httpx.HTTPError as exc:
        raise EvolutionError(f"Evolution API inacessível: {exc}") from exc


async def send_text(to: str, body: str) -> dict[str, Any]:
    data = await request("POST", f"/message/sendText/{settings.evolution_instance}", {"number": to, "text": body})
    # mesma forma da resposta da API oficial, para quem chama não ter de distinguir
    return {"messages": [{"id": data["key"]["id"]}]}


async def fetch_media(message_id: str) -> bytes:
    data = await request(
        "POST", f"/chat/getBase64FromMediaMessage/{settings.evolution_instance}",
        {"message": {"key": {"id": message_id}}},
    )
    return base64.b64decode(data["base64"])
