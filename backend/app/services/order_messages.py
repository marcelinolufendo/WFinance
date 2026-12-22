"""Mensagens enviadas ao cliente sobre as suas encomendas."""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import Product
from app.models.orders import Order, PaymentStatus


async def _deposit_paid(db: AsyncSession, order: Order, total: float) -> float:
    """Valor do depósito segundo a percentagem de cada produto; 50% se nenhum a definir."""
    products = (await db.scalars(select(Product).where(Product.deposit_percent.is_not(None)))).all()
    by_id = {p.id: p.deposit_percent for p in products}
    by_name = {p.name.strip().lower(): p.deposit_percent for p in products}
    deposit = 0.0
    for item in order.items or []:
        percent = by_id.get(item.get("product_id")) or by_name.get(str(item.get("name", "")).strip().lower())
        if percent:
            deposit += float(item.get("quantity", 1)) * float(item.get("unit_price", 0)) * percent / 100
    return min(deposit, total) if deposit else total / 2


async def delivered_message(db: AsyncSession, order: Order) -> str:
    total = float(order.total_amount or 0)
    paid = await _deposit_paid(db, order, total) if order.payment_status == PaymentStatus.partial else 0.0
    if order.payment_status == PaymentStatus.paid:
        amount = "Pagamento já recebido."
    else:
        already = f" (já pagou {paid:,.0f} AOA)" if paid else ""
        amount = f"Valor a pagar: *{total - paid:,.0f} AOA*{already}"
    return (
        f"🎉 A tua encomenda *#{order.id}* foi entregue!\n\n"
        f"{amount}\n\n"
        "Por favor confirma o recebimento respondendo *'Recebi'*. Obrigado! 🙏"
    )
