"""Percorre os endpoints de escrita e leitura para apanhar erros 500."""


async def test_crud_endpoints_do_not_fail(client, sample_conversation):
    cid, conv = sample_conversation.contact_id, sample_conversation.id
    failures = []

    async def call(method, url, **kw):
        try:
            r = await client.request(method, url, **kw)
        except Exception as exc:  # o transporte de testes propaga a excepção em vez de 500
            failures.append(f"{method} {url}: {type(exc).__name__}")
            return {}
        if r.status_code >= 400:
            failures.append(f"{method} {url}: {r.status_code} {r.text[:80]}")
            return {}
        return r.json() if r.headers.get("content-type", "").startswith("application/json") else {}

    order = await call("POST", "/orders", json={"contact_id": cid, "items": [{"name": "a", "quantity": 1, "unit_price": 5}]})
    oid = order.get("id", 1)
    await call("GET", "/orders")
    await call("GET", f"/orders/{oid}")
    await call("PUT", f"/orders/{oid}", json={"contact_id": cid})
    await call("PATCH", f"/orders/{oid}/status?status=draft")
    await call("PATCH", f"/orders/{oid}/return?return_status=requested")
    delivery = await call("POST", f"/orders/{oid}/delivery", json={"address": "x"})
    await call("GET", "/deliveries")
    await call("PUT", f"/deliveries/{delivery.get('id', 1)}", json={"status": "delivered"})
    for path, body in (
        ("products", {"name": "p"}), ("services", {"name": "s"}), ("campaigns", {"name": "c"}),
    ):
        item = await call("POST", f"/{path}", json=body)
        await call("PUT", f"/{path}/{item.get('id', 1)}", json=body)
        await call("GET", f"/{path}")
    customer = await call("POST", "/customers", json={"phone": "244900000002"})
    await call("PUT", f"/customers/{customer.get('id', 1)}", json={"name": "n"})
    await call("GET", f"/customers/{cid}")
    await call("GET", f"/customers/{cid}/history")
    kb = await call("POST", "/knowledge-base", json={"title": "t", "content": "c"})
    await call("PUT", f"/knowledge-base/{kb.get('id', 1)}", json={"title": "t", "content": "d"})
    await call("GET", "/knowledge-base")
    await call("PUT", "/bot/config", json={})
    await call("GET", "/bot/config")
    qr = await call("POST", "/quick-replies", json={"title": "t", "content": "c"})
    await call("PUT", f"/quick-replies/{qr.get('id', 1)}", json={"title": "t", "content": "d"})
    await call("PATCH", f"/conversations/{conv}/mode")
    await call("PATCH", f"/conversations/{conv}/resolve")
    await call("PATCH", f"/conversations/{conv}/notes", json={"internal_notes": "n"})
    await call("GET", "/conversations?status=all")
    await call("GET", "/dashboard")
    await call("GET", "/export/customers")
    await call("GET", "/export/orders")
    await call("GET", f"/export/orders/{oid}/invoice")
    assert not failures, "\n".join(failures)


async def test_invoice_pdf_with_non_latin_text(client, db_session):
    from app.models import Contact, Order

    contact = Contact(phone="244900000003", address="Rua 1 — Luanda")
    db_session.add(contact)
    await db_session.flush()
    order = Order(contact_id=contact.id, items=[{"name": "Bolo 🎂", "quantity": 1, "unit_price": 1}], notes="“urgente”")
    db_session.add(order)
    await db_session.commit()
    assert (await client.get(f"/export/orders/{order.id}/invoice")).status_code == 200
