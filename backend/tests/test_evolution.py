"""Evolution API: configuração, webhook, envio e que a API oficial continua igual."""
import time
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.config import Settings, settings
from app.models import Conversation, Contact
from app.services import whatsapp
from app.services.evolution_events import to_cloud_payload
from tests.conftest import _Session

_AUTH = {"Authorization": "Bearer hook-token"}


@pytest_asyncio.fixture
async def evolution_provider(monkeypatch):
    monkeypatch.setattr(settings, "whatsapp_provider", "evolution")
    monkeypatch.setattr(settings, "evolution_webhook_token", "hook-token")
    monkeypatch.setattr(settings, "evolution_api_key", "key")


def _upsert(message, kind, **key):
    return {"event": "messages.upsert", "data": {
        "key": {"id": "ABC", "remoteJid": "244923000000@s.whatsapp.net", "fromMe": False, **key},
        "pushName": "Ana", "messageType": kind, "message": message, "messageTimestamp": int(time.time()),
    }}


def _value(payload):
    return to_cloud_payload(payload)["entry"][0]["changes"][0]["value"]


def test_texto_vira_formato_da_meta():
    value = _value(_upsert({"conversation": "olá"}, "conversation"))
    assert value["messages"] == [{"from": "244923000000", "id": "ABC", "type": "text", "text": {"body": "olá"}}]
    assert value["contacts"] == [{"wa_id": "244923000000", "profile": {"name": "Ana"}}]


def test_imagem_usa_o_id_da_mensagem():
    value = _value(_upsert({"imageMessage": {"mimetype": "image/jpeg"}}, "imageMessage"))
    assert value["messages"][0]["image"] == {"id": "ABC", "mime_type": "image/jpeg"}


def test_identificador_lid_usa_o_numero_alternativo():
    value = _value(_upsert({"conversation": "oi"}, "conversation",
                           remoteJid="999@lid", remoteJidAlt="244911@s.whatsapp.net"))
    assert value["messages"][0]["from"] == "244911"


@pytest.mark.parametrize("key", [{"fromMe": True}, {"remoteJid": "12345@g.us"},
                                 {"remoteJid": "status@broadcast"}, {"remoteJid": "999@lid"}])
def test_ignora_proprias_grupos_estados_e_sem_numero(key):
    assert _value(_upsert({"conversation": "x"}, "conversation", **key))["messages"] == []


def test_ignora_mensagens_antigas_e_reacoes():
    old = _upsert({"conversation": "x"}, "conversation")
    old["data"]["messageTimestamp"] = int(time.time()) - 3 * 86400
    assert _value(old)["messages"] == []
    assert _value(_upsert({"reactionMessage": {}}, "reactionMessage"))["messages"] == []


def test_estado_de_entrega():
    value = _value({"event": "messages.update", "data": {"keyId": "ABC", "fromMe": True, "status": "DELIVERY_ACK"}})
    assert value["statuses"] == [{"id": "ABC", "status": "delivered"}]


@pytest.mark.asyncio
async def test_webhook_exige_token(client, evolution_provider):
    body = _upsert({"conversation": "olá"}, "conversation")
    assert (await client.post("/webhook/evolution", json=body)).status_code == 403
    bad = await client.post("/webhook/evolution", json=body, headers={"Authorization": "Bearer errado"})
    assert bad.status_code == 403


@pytest.mark.asyncio
async def test_webhook_guarda_a_mensagem(client, evolution_provider):
    with patch("app.routes.webhook.AsyncSessionLocal", _Session), \
         patch("app.routes.webhook._check_delivery_confirmation", new_callable=AsyncMock), \
         patch("app.routes.webhook._send_welcome", new_callable=AsyncMock):
        r = await client.post("/webhook/evolution", json=_upsert({"conversation": "olá"}, "conversation"), headers=_AUTH)
    assert r.status_code == 200
    async with _Session() as db:
        conv = await db.scalar(select(Conversation).join(Contact).where(Contact.phone == "244923000000"))
        assert conv.last_message_preview == "olá"


@pytest.mark.asyncio
async def test_cada_webhook_so_aceita_o_seu_fornecedor(client, evolution_provider, monkeypatch):
    assert (await client.post("/webhook", json={})).status_code == 404
    monkeypatch.setattr(settings, "whatsapp_provider", "cloud")
    assert (await client.post("/webhook/evolution", json={}, headers=_AUTH)).status_code == 404


@pytest.mark.asyncio
async def test_envio_pela_evolution(evolution_provider):
    with patch("app.services.evolution.request", new_callable=AsyncMock, return_value={"key": {"id": "XYZ"}}) as req:
        result = await whatsapp.send_text("244923000000", "olá")
    assert result == {"messages": [{"id": "XYZ"}]}
    req.assert_awaited_once_with("POST", f"/message/sendText/{settings.evolution_instance}",
                                 {"number": "244923000000", "text": "olá"})


@pytest.mark.asyncio
async def test_envio_pela_api_oficial_continua_igual():
    with patch("app.services.whatsapp._post_message", new_callable=AsyncMock, return_value={}) as post:
        await whatsapp.send_text("244923000000", "olá")
    assert post.await_args.args[0]["messaging_product"] == "whatsapp"


def test_configuracao_exige_as_variaveis_do_fornecedor(monkeypatch):
    for name in ("WHATSAPP_TOKEN", "EVOLUTION_API_KEY", "EVOLUTION_WEBHOOK_TOKEN"):
        monkeypatch.delenv(name, raising=False)
    base = {"database_url": "sqlite://", "anthropic_api_key": ""}
    with pytest.raises(ValueError, match="EVOLUTION_API_KEY"):
        Settings(_env_file=None, whatsapp_provider="evolution", **base)
    with pytest.raises(ValueError, match="WHATSAPP_TOKEN"):
        Settings(_env_file=None, **base)
