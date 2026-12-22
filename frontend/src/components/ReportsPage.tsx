import { useState } from "react";
import { fetchReports } from "../api";
import { Badge, BarChart, Loading, PageHeader, Seg, Stat, useLoad } from "../ui";
import { money, shortDay, todayKey } from "../format";

const minutes = (m: number | null) => (m === null ? "—" : m < 60 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);

export default function ReportsPage({ onProducts }: { onProducts: () => void }) {
  const { data, error, reload } = useLoad(fetchReports);
  const [range, setRange] = useState<"7" | "30">("30");

  if (!data) return <section className="page"><Loading error={error} retry={reload} /></section>;

  // o servidor só devolve os dias com movimento: os outros aparecem a zero
  const days = Array.from({ length: +range }, (_, i) => todayKey(i - (+range - 1)));
  const convs = new Map(data.conversations_by_day.map((d) => [d.date, d.conversations]));
  const orders = new Map(data.orders_by_day.map((d) => [d.date, d]));

  return (
    <section className="page" aria-label="Relatórios">
      <PageHeader title="Relatórios" sub="Desde o início, com a evolução por dia" />
      <div className="stats">
        <Stat label="Conversas" value={data.totals.conversations} sub={`${data.totals.resolved} resolvidas`} />
        <Stat label="Encomendas entregues" value={data.totals.delivered_orders} />
        <Stat label="Receita total" value={money(data.totals.total_revenue)} />
        <Stat label="Clientes" value={data.totals.customers} />
        <Stat label="Tempo médio de resposta" value={minutes(data.avg_response_minutes)} />
        <Stat label="Taxa de conversão" value={`${data.conversion_rate.toFixed(1)}%`} sub="conversas que geraram encomenda" />
      </div>
      <Seg fit value={range} onChange={setRange} options={[["7", "7 dias"], ["30", "30 dias"]]} />
      <div className="two">
        <BarChart title="Conversas novas por dia" data={days.map((d) => ({ label: shortDay(d), value: convs.get(d) ?? 0 }))} format={(v) => `${v} ${v === 1 ? "conversa" : "conversas"}`} />
        <BarChart title="Valor encomendado por dia" data={days.map((d) => ({ label: shortDay(d), value: orders.get(d)?.revenue ?? 0 }))} format={money} />
      </div>
      <div className="two">
        <div className="card">
          <h2>Palavras mais usadas pelos clientes</h2>
          {data.top_words.map((w) => <div className="line" key={w.word}><span>{w.word}</span><strong>{w.count}</strong></div>)}
          {data.top_words.length === 0 && <p className="empty">Sem dados suficientes.</p>}
        </div>
        <div className="card">
          <h2>Stock baixo</h2>
          {data.stock_alerts.map((p) => <div className="line" key={p.id}><span>{p.name}</span><Badge tone="danger">{p.stock} de {p.stock_min}</Badge></div>)}
          {data.stock_alerts.length === 0 ? <p className="empty">Todos os produtos têm stock suficiente.</p> :
            <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={onProducts}>Ver produtos</button>}
        </div>
      </div>
    </section>
  );
}
