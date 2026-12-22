import { useEffect } from "react";
import { fetchDashboard, fetchOrders, fetchProducts } from "../api";
import type { Conversation } from "../types";
import type { Section } from "../App";
import { BarChart, Loading, PageHeader, Stat, useLoad } from "../ui";
import { money } from "../format";

export function DashboardPage({ conversations, onGo, onReady }: {
  conversations: Conversation[];
  onGo: (s: Section) => void;
  onReady: () => void;
}) {
  const { data, error, reload } = useLoad(async () => {
    const [dashboard, orders, products] = await Promise.all([fetchDashboard(), fetchOrders(), fetchProducts()]);
    return { dashboard, orders, products };
  });

  useEffect(() => {
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [reload]);

  if (!data) return <section className="page"><Loading error={error} retry={reload} /></section>;
  const d = data.dashboard;

  const low = data.products.filter((p) => p.stock !== null && p.stock_min !== null && p.stock <= p.stock_min);
  const todo = [
    [conversations.filter((c) => !c.resolved_at && c.window_open && c.controlled_by === "human").length, "Conversas com a equipa", "Entregues a si, com a janela aberta", () => onGo("chat")],
    [data.orders.filter((o) => o.status === "draft" || o.status === "awaiting_deposit").length, "Encomendas por confirmar", "Rascunhos e depósitos em falta", () => onGo("orders")],
    [data.orders.filter((o) => o.delivery?.status === "pending" && o.status === "delivering").length, "Encomendas sem estafeta", "Prontas para sair", onReady],
    [low.length, "Produtos com stock baixo", low.map((p) => p.name).join(", "), () => onGo("products")],
  ] as const;
  const pending = todo.filter(([n]) => n > 0);

  return (
    <section className="page" aria-label="Painel">
      <PageHeader title="Painel" sub={`${new Date().toLocaleDateString("pt-AO", { weekday: "long", day: "numeric", month: "long" })} · atualiza a cada 30 segundos`} />
      <div className="card">
        <h2>A fazer agora</h2>
        {pending.map(([n, title, sub, open]) => (
          <button type="button" className="task" key={title} onClick={open}>
            <span className="count">{n}</span>
            <span style={{ flex: 1, minWidth: 0 }}><strong>{title}</strong><span className="muted ell" style={{ display: "block" }}>{sub}</span></span>
            <span style={{ color: "#8E0F74", fontWeight: 600 }}>Abrir</span>
          </button>
        ))}
        {pending.length === 0 && <p className="empty">Está tudo em dia.</p>}
      </div>
      <div className="stats">
        <Stat label="Conversas abertas" value={d.conversations.open} sub={`${d.conversations.new_today} ${d.conversations.new_today === 1 ? "nova" : "novas"} hoje`} />
        <Stat label="Encomendas em aberto" value={d.orders.pending + d.orders.delivering} sub={`${d.orders.delivering} em entrega`} />
        <Stat label="Receita do mês" value={money(d.revenue.month)} sub={`${d.orders.delivered_month} ${d.orders.delivered_month === 1 ? "encomenda" : "encomendas"}`} />
        <Stat label="Entregas hoje" value={d.deliveries.today} sub={`${d.deliveries.on_way} a caminho`} />
      </div>
      <div className="two">
        <BarChart title="Encomendas, últimos 7 dias" data={d.orders_by_day.map((x) => ({ label: x.date, value: x.orders }))} format={(v) => `${v} ${v === 1 ? "encomenda" : "encomendas"}`} />
        <BarChart title="Receita entregue, últimos 7 dias" data={d.orders_by_day.map((x) => ({ label: x.date, value: x.revenue }))} format={money} />
      </div>
      <div className="two">
        {([
          ["Clientes e mensagens", [["Total de clientes", d.customers.total], ["Novos este mês", d.customers.new_month], ["Mensagens hoje", d.messages.today], ["Recebidas hoje", d.messages.inbound_today]]],
          ["Totais", [["Encomendas", d.orders.total], ["Receita total", money(d.revenue.total)], ["Produtos", d.catalog.products], ["Serviços", d.catalog.services]]],
        ] as [string, [string, string | number][]][]).map(([title, rows]) => (
          <div className="card" key={title}>
            <h2>{title}</h2>
            {rows.map(([label, value]) => <div className="line" key={label}><span className="muted">{label}</span><strong>{value}</strong></div>)}
          </div>
        ))}
      </div>
    </section>
  );
}
