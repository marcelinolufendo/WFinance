import { useState } from "react";
import { changeOrderStatus, exportInvoicePdf, fetchOrders, sendInvoiceWhatsApp, updateOrderReturn } from "../api";
import type { Order } from "../types";
import { Badge, Button, Chips, Field, Loading, Modal, PageHeader, useLoad, useUi } from "../ui";
import type { Tone } from "../ui";
import { day, money } from "../format";
import { Item } from "./ListPage";
import { ORDER_STATUS, OrderForm } from "./OrderForm";
import { DeliveryForm } from "./DeliveryForm";

type Filter = "open" | "done" | "all";
const DONE = ["delivered", "completed"];
const TONES: Partial<Record<Order["status"], Tone>> = { draft: "peach", awaiting_deposit: "peach", delivered: "success", completed: "success", cancelled: "danger" };
const RETURN: Record<Order["return_status"], string> = { none: "Sem devolução", requested: "Pedida", approved: "Aprovada", refunded: "Reembolsada", rejected: "Rejeitada" };

export function OrdersPage() {
  const { notify, fail, confirm } = useUi();
  const { data, error, reload } = useLoad(fetchOrders);
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ order?: Order } | null>(null);
  const [invoice, setInvoice] = useState<Order | null>(null);
  const [returning, setReturning] = useState<Order | null>(null);
  const [returnStatus, setReturnStatus] = useState<Order["return_status"]>("requested");
  const [returnNotes, setReturnNotes] = useState("");
  const [deliveryFor, setDeliveryFor] = useState<Order | null>(null);

  if (!data) return <section className="page"><Loading error={error} retry={reload} /></section>;

  const q = query.trim().toLowerCase();
  const shown = data.filter((o) => {
    if (filter === "done" && !DONE.includes(o.status)) return false;
    if (filter === "open" && (DONE.includes(o.status) || o.status === "cancelled")) return false;
    return !q || `#${o.id} ${o.contact?.name ?? ""} ${o.contact?.phone ?? ""}`.toLowerCase().includes(q);
  });
  const openCount = data.filter((o) => !DONE.includes(o.status) && o.status !== "cancelled").length;

  async function confirmOrder(o: Order) {
    if (!(await confirm({ title: `Confirmar a encomenda #${o.id}?`, text: "O cliente recebe uma mensagem a dizer que foi confirmada.", label: "Sim, confirmar" }))) return;
    try {
      await changeOrderStatus(o.id, "confirmed");
      notify("Encomenda confirmada.");
      await reload();
      if (!o.delivery) setDeliveryFor({ ...o, status: "confirmed" });
    } catch (e) {
      fail(e);
    }
  }

  async function saveReturn() {
    if (!returning) return;
    try {
      await updateOrderReturn(returning.id, returnStatus, returnNotes);
      notify("Devolução registada.");
      setReturning(null);
      await reload();
    } catch (e) {
      fail(e);
    }
  }

  const act = (action: Promise<void>, ok?: string) => action.then(() => ok && notify(ok)).catch(fail);

  return (
    <section className="page" aria-label="Encomendas">
      <PageHeader title="Encomendas" sub={`${openCount} em aberto`}>
        <Button variant="primary" onClick={() => setForm({})}>Nova encomenda</Button>
      </PageHeader>
      <input className="search" style={{ maxWidth: 360 }} type="search" aria-label="Procurar encomenda" placeholder="Procurar" value={query} onChange={(e) => setQuery(e.target.value)} />
      <Chips value={filter} onChange={setFilter} options={[["open", "Em aberto"], ["done", "Entregues"], ["all", "Todas"]]} />
      <div className="rows">
        {shown.map((o) => (
          <Item key={o.id}
            title={`#${o.id} · ${o.contact?.name ?? o.contact?.phone ?? "—"}`}
            badges={<>
              <Badge tone={TONES[o.status]}>{ORDER_STATUS[o.status]}</Badge>
              <Badge tone={o.payment_status === "paid" ? "success" : o.payment_status === "partial" ? "peach" : "danger"}>
                {o.payment_status === "paid" ? "Pago" : o.payment_status === "partial" ? "Pago em parte" : "Por pagar"}
              </Badge>
              {o.return_status !== "none" && <Badge tone="brand">Devolução {RETURN[o.return_status].toLowerCase()}</Badge>}
            </>}
            text={o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
            meta={[o.delivery?.address, o.delivery?.scheduled_at && `Entrega ${o.delivery.scheduled_at.slice(8, 10)}/${o.delivery.scheduled_at.slice(5, 7)} às ${o.delivery.scheduled_at.slice(11, 16)}`, `Criada a ${day(o.created_at)}`, o.notes].filter(Boolean).join(" · ")}
            amount={money(o.total_amount)}
          >
            {(o.status === "draft" || o.status === "awaiting_deposit") && <button type="button" className="act prim" onClick={() => confirmOrder(o)}>Confirmar</button>}
            {!o.delivery && ["confirmed", "preparing"].includes(o.status) && <button type="button" className="act prim" onClick={() => setDeliveryFor(o)}>Marcar entrega</button>}
            <button type="button" className="act" onClick={() => setInvoice(o)}>Fatura</button>
            <button type="button" className="act quiet" onClick={() => { setReturning(o); setReturnStatus(o.return_status === "none" ? "requested" : o.return_status); setReturnNotes(o.return_notes ?? ""); }}>Devolução</button>
            <button type="button" className="act quiet" onClick={() => setForm({ order: o })}>Editar</button>
          </Item>
        ))}
      </div>
      {shown.length === 0 && <p className="empty">{data.length ? "Sem resultados. Ajuste a procura ou o filtro." : "Ainda não há encomendas."}</p>}

      {form && <OrderForm order={form.order} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      {deliveryFor && <DeliveryForm order={deliveryFor} onClose={() => setDeliveryFor(null)} onSaved={() => { setDeliveryFor(null); reload(); }} />}
      {invoice && (
        <Modal title={`Fatura da encomenda #${invoice.id}`} onClose={() => setInvoice(null)}>
          <span className="muted">{invoice.contact?.name ?? invoice.contact?.phone}</span>
          {invoice.items.map((i, n) => <div className="line" key={n}><span>{i.quantity}× {i.name}</span><strong>{money(i.quantity * i.unit_price)}</strong></div>)}
          <div className="line"><span>Total</span><strong>{money(invoice.total_amount)}</strong></div>
          <Button variant="secondary" onClick={() => act(exportInvoicePdf(invoice.id))}>Descarregar PDF</Button>
          <Button onClick={() => { act(sendInvoiceWhatsApp(invoice.id), "Fatura enviada."); setInvoice(null); }}>Enviar ao cliente por WhatsApp</Button>
        </Modal>
      )}
      {returning && (
        <Modal title={`Devolução da encomenda #${returning.id}`} onClose={() => setReturning(null)}>
          <Chips label="Estado" value={returnStatus} onChange={setReturnStatus} options={(["requested", "approved", "refunded", "rejected", "none"] as const).map((v) => [v, RETURN[v]])} />
          <Field label="Notas" hint={returnStatus === "refunded" ? "O cliente recebe uma mensagem sobre o reembolso." : undefined}>
            <textarea className="area" rows={3} value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} />
          </Field>
          <Button variant="primary" onClick={saveReturn}>Guardar</Button>
        </Modal>
      )}
    </section>
  );
}
