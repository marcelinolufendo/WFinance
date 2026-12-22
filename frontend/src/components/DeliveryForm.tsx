import { useState } from "react";
import { createDelivery, fetchCustomers, updateDelivery, updateOrder } from "../api";
import type { Delivery, Order } from "../types";
import { Button, Field, Modal, useUi } from "../ui";
import { localInput } from "../format";
import { orderPayload } from "./OrderForm";

export type DeliveryData = Parameters<typeof updateDelivery>[1];

export const deliveryData = (d: Delivery, patch: Partial<DeliveryData> = {}): DeliveryData => ({
  status: d.status,
  address: d.address,
  contact_name: d.contact_name,
  contact_phone: d.contact_phone,
  scheduled_at: d.scheduled_at,
  driver_name: d.driver_name,
  notes: d.notes,
  ...patch,
});

// Cria a entrega de uma encomenda. O servidor passa a encomenda para "em entrega" ao
// criar, por isso repomos o estado sem enviar mensagem: ainda não saiu.
export async function createPendingDelivery(order: Order, data: DeliveryData, status: Order["status"] = "preparing") {
  await createDelivery(order.id, data);
  await updateOrder(order.id, orderPayload(order, { status }));
}

export function DeliveryForm({ order, delivery, orders, onClose, onSaved }: {
  order?: Order;
  delivery?: Delivery;
  orders?: Order[]; // encomendas sem entrega, para escolher
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify, fail } = useUi();
  const [chosen, setChosen] = useState<Order | undefined>(order);
  const [form, setForm] = useState({
    address: delivery?.address ?? "",
    contact_name: delivery?.contact_name ?? order?.contact?.name ?? "",
    contact_phone: delivery?.contact_phone ?? order?.contact?.phone ?? "",
    scheduled_at: localInput(delivery?.scheduled_at ?? null),
    driver_name: delivery?.driver_name ?? "",
    notes: delivery?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function choose(id: number) {
    const o = orders?.find((x) => x.id === id);
    setChosen(o);
    if (!o?.contact) return;
    setForm((f) => ({ ...f, address: "", contact_name: o.contact!.name ?? "", contact_phone: o.contact!.phone }));
    const customer = (await fetchCustomers().catch(() => [])).find((c) => c.id === o.contact!.id);
    // a morada do cliente chega depois: não substitui o que entretanto foi escrito
    setForm((f) => ({ ...f, address: f.address || (customer?.address ?? "") }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!delivery && !chosen) return notify("Escolha a encomenda.");
    const data: DeliveryData = {
      status: delivery?.status ?? "pending",
      address: form.address || null,
      contact_name: form.contact_name || null,
      contact_phone: form.contact_phone || null,
      scheduled_at: form.scheduled_at || null,
      driver_name: form.driver_name || null,
      notes: form.notes || null,
    };
    setSaving(true);
    try {
      if (delivery) await updateDelivery(delivery.id, data);
      else await createPendingDelivery(chosen!, data, chosen!.status === "draft" ? "confirmed" : chosen!.status);
      notify(delivery ? "Entrega guardada." : "Entrega criada.");
      onSaved();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={delivery ? `Editar entrega #${delivery.order_id}` : "Nova entrega"} onClose={onClose}>
      <form className="menu" style={{ gap: 14 }} onSubmit={save}>
        {orders && (orders.length === 0 ? <span className="muted">Não há encomendas à espera de entrega.</span> : (
          <Field label="Encomenda">
            <select className="search" value={chosen?.id ?? 0} onChange={(e) => choose(+e.target.value)}>
              <option value={0}>Escolher encomenda…</option>
              {orders.map((o) => <option key={o.id} value={o.id}>#{o.id} · {o.contact?.name ?? o.contact?.phone}</option>)}
            </select>
          </Field>
        ))}
        <Field label="Morada"><textarea className="area" rows={2} value={form.address} onChange={set("address")} /></Field>
        <Field label="Dia e hora"><input className="search" type="datetime-local" value={form.scheduled_at} onChange={set("scheduled_at")} /></Field>
        <div className="grid2">
          <Field label="Quem recebe"><input className="search" value={form.contact_name} onChange={set("contact_name")} /></Field>
          <Field label="Telefone"><input className="search" type="tel" value={form.contact_phone} onChange={set("contact_phone")} /></Field>
        </div>
        <Field label="Estafeta"><input className="search" value={form.driver_name} onChange={set("driver_name")} /></Field>
        <Field label="Notas"><textarea className="area" rows={2} value={form.notes} onChange={set("notes")} /></Field>
        <div className="acts">
          <Button variant="primary" type="submit" disabled={saving}>{saving ? "A guardar…" : "Guardar"}</Button>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  );
}
