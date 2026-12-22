"""Testes de regressão para erros encontrados na análise."""
import json
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
import jwt

from app.main import app
from app.models import Order, OrderStatus, Delivery
from app.services.bot import _parse_response
from app.services.confirmation import confirms_delivery


@pytest.mark.parametrize("text", ["Recebi", "recebi sim, obrigado!", "Já recebi a encomenda", "Chegou tudo bem"])
def test_confirmation_accepted(text):
    assert confirms_delivery(text)


@pytest.mark.parametrize("text", ["não recebi nada", "ainda não chegou", "recebi?", "sim", "ok", "assim é difícil", "recebi mas está partido"])
def test_confirmation_rejected(text):
    assert not confirms_delivery(text)


def test_bot_keeps_delivery_data():
    raw = json.dumps({"reply": "a", "action": "create_order", "items": [], "delivery": {"address": "x"}})
    assert _parse_response(raw)["delivery"] == {"address": "x"}


async def test_forged_token_with_old_default_key_is_rejected(reset_db):
    token = jwt.encode({"sub": "admin"}, "CHANGE_ME_IN_PRODUCTION", algorithm="HS256")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        assert (await c.get("/orders", headers={"Authorization": f"Bearer {token}"})).status_code == 401
        assert (await c.get("/auth/status")).status_code == 401


async def test_delete_order_with_delivery(client, sample_conversation, db_session):
    order = Order(contact_id=sample_conversation.contact_id, items=[])
    order.delivery = Delivery()
    db_session.add(order)
    await db_session.commit()
    assert (await client.delete(f"/orders/{order.id}")).status_code == 204


async def test_completed_order_counts_as_sale(client, sample_conversation, db_session):
    db_session.add(Order(contact_id=sample_conversation.contact_id, items=[], total_amount=100, status=OrderStatus.completed))
    await db_session.commit()
    assert (await client.get("/customers")).json()[0]["total_spent"] == 100
    assert (await client.get("/dashboard")).json()["revenue"]["total"] == 100


async def test_campaign_with_template(client, sample_conversation):
    created = await client.post("/campaigns", json={"name": "c", "template_name": "promo"})
    assert created.status_code == 201
    assert created.json()["template_name"] == "promo"
    send = AsyncMock(side_effect=Exception("recusado"))
    with patch("app.services.whatsapp.send_template", new=send):
        result = (await client.post(f"/campaigns/{created.json()['id']}/send", json={})).json()
    assert (result["sent"], result["failed"]) == (0, 1)


async def test_delete_assigned_tag(client, sample_conversation):
    tag = (await client.post("/tags", json={"name": "t"})).json()
    await client.post(f"/tags/conversation/{sample_conversation.id}/{tag['id']}")
    assert (await client.delete(f"/tags/{tag['id']}")).status_code == 204


def test_websocket_requires_token():
    from starlette.testclient import TestClient
    from starlette.websockets import WebSocketDisconnect
    from app.services.auth import create_token

    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/global"):
            pass
    with client.websocket_connect("/ws/global", subprotocols=["bearer", create_token("t")]) as ws:
        assert ws.accepted_subprotocol == "bearer"


async def test_delivering_from_deliveries_page_asks_for_confirmation(client, sample_conversation, db_session):
    from app.models import Product

    db_session.add(Product(name="Bolo", deposit_percent=30))
    order = Order(
        contact_id=sample_conversation.contact_id, total_amount=1000, payment_status="partial",
        items=[{"name": "Bolo", "quantity": 1, "unit_price": 1000}],
    )
    order.delivery = Delivery()
    db_session.add(order)
    await db_session.commit()

    send = AsyncMock()
    with patch("app.services.whatsapp.send_text", new=send):
        for _ in range(2):  # guardar outra vez não repete a mensagem
            resp = await client.put(f"/deliveries/{order.delivery.id}", json={"status": "delivered"})
            assert resp.status_code == 200
    send.assert_called_once()
    message = send.call_args.args[1]
    assert "Valor a pagar: *700 AOA*" in message and "Recebi" in message
