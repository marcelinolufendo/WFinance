import { useState } from "react";
import { createOrder, fetchCustomers, fetchProducts, fetchServices, updateOrder, deleteOrder } from "../api";
import type { Order, OrderItem, OrderPayload } from "../types";
import { Button, Chips, Field, Loading, Modal, useLoad, useUi } from "../ui";
import { money } from "../format";

export const ORDER_STATUS: Record<Order["status"], string> = {
  draft: "Rascunho",
  confirmed: "Confirmada",
  awaiting_deposit: "Aguarda depósito",
  preparing: "Em preparação",
  delivering: "Em entrega",
  delivered: "Entregue",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export const orderPayload = (o: Order, patch: Partial<OrderPayload> = {}): OrderPayload => ({
  contact_id: o.contact!.id,
  conversation_id: o.conversation_id,
  status: o.status,
  payment_method: o.payment_method,
  payment_status: o.payment_status,
  items: o.items,
  total_amount: o.total_amount,
  notes: o.notes,
  ...patch,
});

const EMPTY_ITEM: OrderItem = { name: "", quantity: 1, unit_price: 0 };

export function OrderForm({ order, contact, conversationId, onClose, onSaved }: {
  order?: Order | null;
  contact?: { id: number; name: string | null; phone: string };
  conversationId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify, fail, confirm } = useUi();
  const options = useLoad(async () => {
    const [customers, products, services] = await Promise.all([contact ? [] : fetchCustomers(), fetchProducts(), fetchServices()]);
    return { customers, catalog: [...products.map((p) => ({ ...p, key: `p${p.id}`, productId: p.id as number | null })), ...services.map((s) => ({ ...s, key: `s${s.id}`, productId: null }))] };
  });
  const [contactId, setContactId] = useState(order?.contact?.id ?? contact?.id ?? 0);
  const [status, setStatus] = useState<Order["status"]>(order?.status ?? "draft");
  const [method, setMethod] = useState<Order["payment_method"]>(order?.payment_method ?? "pending");
  const [payment, setPayment] = useState<Order["payment_status"]>(order?.payment_status ?? "unpaid");
  const [items, setItems] = useState<OrderItem[]>(order?.items.length ? order.items : [EMPTY_ITEM]);
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const total = items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const setItem = (idx: number, patch: Partial<OrderItem>) => setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const filled = items.filter((i) => i.name.trim());
    if (!contactId) return notify("Escolha o cliente.");
    if (!filled.length) return notify("Acrescente pelo menos um artigo.");
    setSaving(true);
    try {
      const payload: OrderPayload = {
        contact_id: contactId,
        conversation_id: order ? order.conversation_id : conversationId,
        status,
        payment_method: method,
        payment_status: payment,
        items: filled,
        total_amount: total || null,
        notes: notes || null,
      };
      if (order) await updateOrder(order.id, payload);
      else await createOrder(payload);
      notify(order ? "Encomenda guardada." : "Encomenda criada.");
      onSaved();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!order || !(await confirm({ title: `Eliminar a encomenda #${order.id}?`, text: "A encomenda e a respetiva entrega são apagadas. Não se pode anular.", label: "Sim, eliminar" }))) return;
    try {
      await deleteOrder(order.id);
      notify("Encomenda eliminada.");
      onSaved();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <Modal title={order ? `Editar encomenda #${order.id}` : "Nova encomenda"} onClose={onClose}>
      {!options.data ? <Loading error={options.error} retry={options.reload} /> : (
        <form className="menu" style={{ gap: 14 }} onSubmit={save}>
          {contact ? <span className="muted">{contact.name ?? contact.phone}</span> : (
            <Field label="Cliente">
              <select className="search" value={contactId} onChange={(e) => setContactId(+e.target.value)}>
                <option value={0}>Escolher cliente…</option>
                {options.data.customers.map((c) => <option key={c.id} value={c.id}>{c.name ?? c.phone} ({c.phone})</option>)}
              </select>
            </Field>
          )}
          <div className="field">
            <span className="lbl">Artigos</span>
            {items.map((item, idx) => (
              <div className="menu" key={idx}>
                {options.data!.catalog.length > 0 && (
                  <select className="search" aria-label="Escolher do catálogo" value="" onChange={(e) => {
                    const c = options.data!.catalog.find((x) => x.key === e.target.value);
                    if (c) setItem(idx, { name: c.name, unit_price: c.price ?? 0, product_id: c.productId });
                  }}>
                    <option value="">Escolher do catálogo…</option>
                    {options.data!.catalog.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                  </select>
                )}
                <div className="irow">
                  <input className="search" aria-label="Artigo" placeholder="Artigo" value={item.name} onChange={(e) => setItem(idx, { name: e.target.value })} />
                  <input className="search" type="number" min={0.1} step={0.1} aria-label="Quantidade" value={item.quantity} onChange={(e) => setItem(idx, { quantity: +e.target.value })} />
                  <input className="search" type="number" min={0} aria-label="Preço unitário" placeholder="Preço" value={item.unit_price || ""} onChange={(e) => setItem(idx, { unit_price: +e.target.value })} />
                  <button type="button" className="icon" aria-label="Remover artigo" disabled={items.length === 1} onClick={() => setItems(items.filter((_, i) => i !== idx))}>×</button>
                </div>
              </div>
            ))}
            <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={() => setItems([...items, EMPTY_ITEM])}>+ Adicionar artigo</button>
            <strong>Total: {money(total)}</strong>
          </div>
          {order && (
            <Field label="Estado" hint="Mudar aqui não envia mensagem ao cliente.">
              <select className="search" value={status} onChange={(e) => setStatus(e.target.value as Order["status"])}>
                {Object.entries(ORDER_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
          )}
          <Chips label="Forma de pagamento" value={method} onChange={setMethod} options={[["pending", "Pendente"], ["cash", "Dinheiro"], ["transfer", "Transferência"], ["mobile_money", "Multicaixa Express"]]} />
          <Chips label="Pagamento" value={payment} onChange={setPayment} options={[["unpaid", "Por pagar"], ["partial", "Parcial"], ["paid", "Pago"]]} />
          <Field label="Notas"><textarea className="area" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="acts">
            <Button variant="primary" type="submit" disabled={saving}>{saving ? "A guardar…" : "Guardar"}</Button>
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            {order && <button type="button" className="link danger" onClick={remove}>Eliminar</button>}
          </div>
        </form>
      )}
    </Modal>
  );
}
