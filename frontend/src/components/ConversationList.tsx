import { useState } from "react";
import type { Conversation } from "../types";
import { Badge, BrandM, Seg } from "../ui";
import { serverDate, time } from "../format";

interface Props {
  conversations: Conversation[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  unread: Record<number, number>;
}

type Filter = "open" | "human" | "bot" | "resolved";

const when = (iso: string) =>
  serverDate(iso).toDateString() === new Date().toDateString()
    ? time(iso)
    : serverDate(iso).toLocaleDateString("pt-AO", { day: "2-digit", month: "2-digit" });

export function ConversationList({ conversations, selectedId, onSelect, unread }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("open");

  const q = search.trim().toLowerCase();
  const filtered = conversations.filter((c) => {
    if (q) return (c.contact.name ?? "").toLowerCase().includes(q) || c.contact.phone.includes(q);
    if (filter === "resolved") return !!c.resolved_at;
    if (c.id === selectedId) return true;
    return !c.resolved_at && (filter === "open" || c.controlled_by === filter);
  });

  return (
    <section className="list" aria-label="Lista de conversas">
      <div className="pad menu" style={{ gap: 12 }}>
        <BrandM />
        <h1>Conversas</h1>
        <input className="search" type="search" aria-label="Procurar conversa" placeholder="Procurar nome ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Seg value={filter} onChange={setFilter} options={[["open", "Abertas"], ["human", "Comigo"], ["bot", "Assistente"], ["resolved", "Resolvidas"]]} />
      </div>
      <div className="scroll">
        {filtered.length === 0 && <p className="empty pad">Nenhuma conversa encontrada.</p>}
        {filtered.map((c) => {
          const count = unread[c.id] ?? 0;
          return (
            <button type="button" key={c.id} className={selectedId === c.id ? "row on" : "row"} onClick={() => onSelect(c.id)}>
              <span className="line">
                <strong className="ell">{c.contact.name ?? c.contact.phone}</strong>
                <span className="muted" style={{ fontSize: 12, flex: "none" }}>{when(c.updated_at)}</span>
              </span>
              <span className="muted ell" style={{ display: "block" }}>{c.last_message_preview ?? c.contact.phone}</span>
              <span className="line" style={{ marginTop: 6, justifyContent: "flex-start" }}>
                {count > 0 && <Badge tone="brand">{count} {count === 1 ? "nova" : "novas"}</Badge>}
                {c.resolved_at && <Badge tone="success">Resolvida</Badge>}
                {!c.window_open && !c.resolved_at && <Badge tone="peach">Janela encerrada</Badge>}
                <span className="muted" style={{ fontSize: 12 }}>{c.controlled_by === "bot" ? "Assistente" : "Equipa"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
