import { useRef, useState } from "react";
import type { Customer } from "../types";
import { fetchCustomers, updateCustomer, createCustomer, importCustomersCSV, fetchCustomerHistory, exportCustomers } from "../api";
import { Badge, Button, Chips, Field, Loading, Modal, PageHeader, useLoad, useUi } from "../ui";
import type { Tone } from "../ui";
import { day, money } from "../format";
import { Item } from "./ListPage";
import { ORDER_STATUS } from "./OrderForm";

const SEGMENTS: Record<Customer["segment"], [string, Tone]> = { lead: ["Lead", "brand"], regular: ["Regular", "neutral"], vip: ["VIP", "peach"], inactive: ["Inativo", "danger"] };
type Segment = Customer["segment"];
type Form = { phone: string; name: string; email: string; address: string; segment: Segment; internal_notes: string };
const BLANK: Form = { phone: "", name: "", email: "", address: "", segment: "regular", internal_notes: "" };
type History = {
  orders: { id: number; status: keyof typeof ORDER_STATUS; total_amount: number | null; items_count: number; created_at: string }[];
  conversations: { id: number; controlled_by: string; last_message_preview: string | null; resolved_at: string | null; created_at: string }[];
};

export function CustomersPage({ onOpenChat }: { onOpenChat: (contactId: number) => void }) {
  const { notify, fail } = useUi();
  const { data, error, reload } = useLoad(fetchCustomers);
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<Segment | "all">("all");
  const [editing, setEditing] = useState<{ id: number | null; form: Form } | null>(null);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<{ customer: Customer; data: History | null } | null>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  if (!data) return <section className="page"><Loading error={error} retry={reload} /></section>;

  const q = search.trim().toLowerCase();
  const shown = data.filter((c) =>
    (segment === "all" || c.segment === segment) &&
    (!q || (c.name ?? "").toLowerCase().includes(q) || c.phone.includes(q) || (c.email ?? "").toLowerCase().includes(q)));
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setEditing((s) => s && { ...s, form: { ...s.form, [k]: e.target.value } });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const f = editing.form;
    if (!editing.id && !f.phone.trim()) return notify("Falta o telefone.");
    const values = { name: f.name || null, email: f.email || null, address: f.address || null, internal_notes: f.internal_notes || null, segment: f.segment };
    setSaving(true);
    try {
      if (editing.id) await updateCustomer(editing.id, values);
      else await createCustomer({ ...values, phone: f.phone.trim() });
      setEditing(null);
      notify("Guardado.");
      await reload();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const r = await importCustomersCSV(file);
      notify(`Importação concluída: ${r.created} criados, ${r.skipped} ignorados.`);
      await reload();
    } catch (err) {
      fail(err);
    }
    if (csvRef.current) csvRef.current.value = "";
  }

  async function openHistory(customer: Customer) {
    setHistory({ customer, data: null });
    try {
      const h = (await fetchCustomerHistory(customer.id)) as unknown as History;
      setHistory((s) => s && { ...s, data: h });
    } catch (err) {
      setHistory(null);
      fail(err);
    }
  }

  return (
    <section className="page" aria-label="Clientes">
      <PageHeader title="Clientes" sub={`${data.length} contactos`}>
        <input ref={csvRef} type="file" accept=".csv" hidden onChange={handleCSV} />
        <Button onClick={() => csvRef.current?.click()} title="Colunas: phone,name,email,address,segment,notes">Importar CSV</Button>
        <Button onClick={() => exportCustomers().catch(fail)}>Exportar Excel</Button>
        <Button variant="primary" onClick={() => setEditing({ id: null, form: BLANK })}>Novo cliente</Button>
      </PageHeader>
      <input className="search" style={{ maxWidth: 360 }} type="search" aria-label="Procurar cliente" placeholder="Procurar" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Chips value={segment} onChange={setSegment} options={[["all", "Todos"], ["lead", "Leads"], ["regular", "Regulares"], ["vip", "VIP"], ["inactive", "Inativos"]]} />
      <div className="rows">
        {shown.map((c) => (
          <Item key={c.id} title={c.name ?? c.phone}
            badges={<Badge tone={SEGMENTS[c.segment][1]}>{SEGMENTS[c.segment][0]}</Badge>}
            text={[c.phone, c.email].filter(Boolean).join(" · ")}
            meta={[`${c.order_count} ${c.order_count === 1 ? "encomenda" : "encomendas"}`, c.address, `Desde ${day(c.created_at)}`].filter(Boolean).join(" · ")}
            amount={c.total_spent > 0 ? money(c.total_spent) : "—"}
          >
            <button type="button" className="act" onClick={() => openHistory(c)}>Histórico</button>
            <button type="button" className="act quiet" onClick={() => setEditing({ id: c.id, form: { phone: c.phone, name: c.name ?? "", email: c.email ?? "", address: c.address ?? "", segment: c.segment, internal_notes: c.internal_notes ?? "" } })}>Editar</button>
          </Item>
        ))}
      </div>
      {shown.length === 0 && <p className="empty">{data.length ? "Sem resultados. Ajuste a procura ou o filtro." : "Ainda não há clientes."}</p>}

      {editing && (
        <Modal title={editing.id ? "Editar cliente" : "Novo cliente"} onClose={() => setEditing(null)}>
          <form className="menu" style={{ gap: 14 }} onSubmit={save}>
            {editing.id ? <span className="muted">{editing.form.phone}</span> : (
              <Field label="Telefone *"><input className="search" type="tel" placeholder="244912345678" value={editing.form.phone} onChange={set("phone")} /></Field>
            )}
            <Field label="Nome"><input className="search" value={editing.form.name} onChange={set("name")} /></Field>
            <Field label="Email"><input className="search" type="email" value={editing.form.email} onChange={set("email")} /></Field>
            <Field label="Morada"><textarea className="area" rows={2} value={editing.form.address} onChange={set("address")} /></Field>
            <Chips label="Segmento" value={editing.form.segment} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, segment: v } })}
              options={Object.entries(SEGMENTS).map(([v, [l]]) => [v as Segment, l])} />
            <Field label="Notas internas" hint="Só a equipa vê."><textarea className="area" rows={3} value={editing.form.internal_notes} onChange={set("internal_notes")} /></Field>
            <div className="acts">
              <Button variant="primary" type="submit" disabled={saving}>{saving ? "A guardar…" : "Guardar"}</Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
            </div>
          </form>
        </Modal>
      )}

      {history && (
        <Modal title={`Histórico de ${history.customer.name ?? history.customer.phone}`} onClose={() => setHistory(null)}>
          {!history.data ? <span className="muted">A carregar…</span> : (
            <>
              <strong>Encomendas ({history.data.orders.length})</strong>
              {history.data.orders.map((o) => (
                <div className="line" key={o.id}><span>#{o.id} · {ORDER_STATUS[o.status] ?? o.status} · {day(o.created_at)}</span><strong>{money(o.total_amount)}</strong></div>
              ))}
              <strong>Conversas ({history.data.conversations.length})</strong>
              {history.data.conversations.map((c) => (
                <div className="line" key={c.id}><span className="ell">{c.last_message_preview ?? "—"}</span><span className="muted">{c.resolved_at ? "Resolvida" : "Aberta"}</span></div>
              ))}
              {history.data.conversations.length > 0 && <Button onClick={() => onOpenChat(history.customer.id)}>Abrir conversa</Button>}
            </>
          )}
        </Modal>
      )}
    </section>
  );
}
