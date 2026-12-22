import { useState } from "react";
import { changeOrderStatus, fetchDeliveries, fetchOrders, updateDelivery, updateOrder } from "../api";
import type { Delivery, Order } from "../types";
import { Badge, BrandM, Button, Field, Icon, Loading, Modal, Seg, useLoad, useUi } from "../ui";
import { hour, money, shortDay, todayKey } from "../format";
import { DeliveryForm, deliveryData } from "./DeliveryForm";
import { orderPayload } from "./OrderForm";

type Stage = 0 | 1 | 2 | 3;
const COLUMNS = ["Por preparar", "Pronta para sair", "A caminho", "Entregue"];
const TABS = ["Preparar", "Prontas", "A caminho", "Entregues"];
const HINTS = ["Nada por preparar.", "Nenhuma à espera de estafeta.", "Ninguém na rua neste momento.", "Ainda sem entregas hoje."];

// "Pronta para sair" = entrega por fazer com a encomenda já marcada como "em entrega"
function stageOf(d: Delivery, o?: Order): Stage {
  if (d.status === "delivered") return 3;
  if (d.status === "on_way") return 2;
  return (o?.status ?? d.order?.status) === "delivering" ? 1 : 0;
}

export function DeliveriesPage({ onOpenChat, initialTab = 0 }: { onOpenChat: (contactId: number) => void; initialTab?: Stage }) {
  const { notify, fail, confirm } = useUi();
  const { data, error, reload } = useLoad(async () => {
    const [deliveries, orders] = await Promise.all([fetchDeliveries(), fetchOrders()]);
    return { deliveries, orders };
  });
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(String(initialTab));
  const [form, setForm] = useState<{ delivery?: Delivery; create?: boolean } | null>(null);
  const [sendOut, setSendOut] = useState<Delivery | null>(null);
  const [driver, setDriver] = useState("");
  const [busy, setBusy] = useState(false);

  if (!data) return <section className="board"><Loading error={error} retry={reload} /></section>;

  const orderById = new Map(data.orders.map((o) => [o.id, o]));
  const today = todayKey();
  const visible = data.deliveries.filter((d) => {
    if (d.status === "failed") return false;
    // as entregues só ficam no quadro no próprio dia
    if (d.status === "delivered" && (d.delivered_at ?? "").slice(0, 10) < todayKey(-1)) return false;
    const q = query.trim().toLowerCase();
    const text = `${d.order?.contact.name ?? ""} ${d.order?.contact.phone ?? ""} ${d.address ?? ""} #${d.order_id} ${d.driver_name ?? ""}`;
    return !q || text.toLowerCase().includes(q);
  });
  const columns = COLUMNS.map((_, i) => visible.filter((d) => stageOf(d, orderById.get(d.order_id)) === i));
  const drivers = [...new Set(data.deliveries.map((d) => d.driver_name).filter(Boolean))] as string[];

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); } catch (e) { fail(e); } finally { setBusy(false); await reload(); }
  }

  // volta a pôr a entrega e a encomenda como estavam, sem enviar mensagens
  const restore = (d: Delivery, o: Order) => async () => {
    await updateDelivery(d.id, deliveryData(d));
    await updateOrder(o.id, orderPayload(o));
    await reload();
  };

  const ready = (d: Delivery, o: Order) => run(async () => {
    await updateOrder(o.id, orderPayload(o, { status: "delivering" }));
    notify(`Encomenda #${o.id} pronta para sair.`, restore(d, o));
  });

  const send = (d: Delivery, o: Order, name: string) => run(async () => {
    await updateDelivery(d.id, deliveryData(d, { status: "on_way", driver_name: name || null }));
    await changeOrderStatus(o.id, "delivering");
    notify("Estafeta a caminho. O cliente foi avisado.", restore(d, o));
  });

  async function delivered(d: Delivery) {
    if (!(await confirm({ title: `Marcar a encomenda #${d.order_id} como entregue?`, text: "O cliente recebe uma mensagem a pedir que confirme.", label: "Sim, foi entregue" }))) return;
    await run(async () => {
      await updateDelivery(d.id, deliveryData(d, { status: "delivered" }));
      notify("Entregue. Pedimos ao cliente que confirme.");
    });
  }

  async function cancel(d: Delivery) {
    if (!(await confirm({ title: `Cancelar a entrega #${d.order_id}?`, text: "A encomenda fica cancelada e o cliente é avisado. Não se pode anular.", label: "Sim, cancelar" }))) return;
    await run(async () => {
      await updateDelivery(d.id, deliveryData(d, { status: "failed" }));
      await changeOrderStatus(d.order_id, "cancelled");
      notify("Entrega cancelada.");
    });
  }

  const withoutDelivery = data.orders.filter((o) => !o.delivery && ["draft", "confirmed", "awaiting_deposit", "preparing"].includes(o.status));

  return (
    <section className="board" aria-label="Entregas">
      <div className="pad ph">
        <BrandM />
        <div style={{ flex: "1 1 240px" }}>
          <h1>Entregas</h1>
          <span className="muted">{columns[0].length} por preparar · {columns[2].length} na rua</span>
        </div>
        <input className="search" style={{ flex: "1 1 180px", maxWidth: 280 }} type="search" aria-label="Procurar entrega" placeholder="Procurar" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant="primary" onClick={() => setForm({ create: true })}>Nova entrega</Button>
      </div>
      <div className="tabs-m">
        <Seg value={tab} onChange={setTab} options={TABS.map((t, i) => [String(i), `${t} ${columns[i].length}`])} />
      </div>
      <div className="cols">
        {COLUMNS.map((name, i) => (
          <div key={name} className={tab === String(i) ? "col cur" : "col"}>
            <h2 className="line"><span>{name}</span><span className="muted">{columns[i].length}</span></h2>
            {columns[i].map((d) => {
              const o = orderById.get(d.order_id);
              const contact = d.order?.contact;
              return (
                <article className="card" key={d.id}>
                  <div className="line">
                    <strong style={{ fontSize: 18 }}>
                      {hour(d.scheduled_at)}
                      {d.scheduled_at && d.scheduled_at.slice(0, 10) !== today && <span className="muted" style={{ fontSize: 13 }}> · {shortDay(d.scheduled_at)}</span>}
                    </strong>
                    <span className="muted">#{d.order_id}</span>
                  </div>
                  <div>
                    <strong>{contact?.name ?? contact?.phone}</strong>
                    <div className="muted">{o?.items.map((it) => `${it.quantity}× ${it.name}`).join(", ")}</div>
                  </div>
                  <div className="meta"><Icon name="pin" size={16} /><span>{d.address ?? "Sem morada"}</span></div>
                  <div className="meta"><Icon name="user" size={16} /><span>{d.driver_name ? `Estafeta: ${d.driver_name}` : "Sem estafeta"}</span></div>
                  <div className="line">
                    <strong>{money(d.order?.total_amount)}</strong>
                    {o && <Badge tone={o.payment_status === "paid" ? "success" : o.payment_status === "partial" ? "peach" : "danger"}>
                      {o.payment_status === "paid" ? "Pago" : o.payment_status === "partial" ? "Pago em parte" : "Por pagar"}
                    </Badge>}
                  </div>
                  {i === 0 && o && <Button variant="secondary" block disabled={busy} onClick={() => ready(d, o)}>Marcar como pronta</Button>}
                  {i === 1 && o && <Button variant="secondary" block disabled={busy} onClick={() => { setDriver(d.driver_name ?? ""); setSendOut(d); }}>Enviar estafeta</Button>}
                  {i === 2 && <Button variant="secondary" block disabled={busy} onClick={() => delivered(d)}>Marcar como entregue</Button>}
                  <div className="line">
                    <button type="button" className="link" onClick={() => contact && onOpenChat(contact.id)}>Ver conversa</button>
                    <button type="button" className="link" onClick={() => setForm({ delivery: d })}>Editar</button>
                    {i < 3 && <button type="button" className="link danger" onClick={() => cancel(d)}>Cancelar</button>}
                  </div>
                </article>
              );
            })}
            {columns[i].length === 0 && <p className="empty">{query ? "Sem resultados." : HINTS[i]}</p>}
          </div>
        ))}
      </div>

      {sendOut && (
        <Modal title={`Quem leva a encomenda #${sendOut.order_id}?`} onClose={() => setSendOut(null)}>
          <span className="muted">{sendOut.address}. O cliente recebe uma mensagem a dizer que vai a caminho.</span>
          {drivers.map((name) => <button type="button" key={name} className="opt" onClick={() => setDriver(name)} aria-pressed={driver === name}>{name}</button>)}
          <Field label="Nome do estafeta"><input className="search" value={driver} onChange={(e) => setDriver(e.target.value)} /></Field>
          <Button variant="primary" disabled={busy} onClick={() => {
            const d = sendOut;
            setSendOut(null);
            send(d, orderById.get(d.order_id)!, driver.trim());
          }}>Enviar estafeta</Button>
        </Modal>
      )}
      {form && (
        <DeliveryForm delivery={form.delivery} orders={form.create ? withoutDelivery : undefined} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />
      )}
    </section>
  );
}
