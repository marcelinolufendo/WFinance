import { useEffect, useRef, useState } from "react";
import type { Conversation, Message, Order, QuickReply, Tag } from "../types";
import {
  fetchMessages, sendMessage, openWebSocket, suggestReply, fetchOrders, updateOrder,
  toggleConversationMode, resolveConversation, updateConversationNotes, fetchQuickReplies,
  fetchTags, fetchConversationTags, addTagToConversation, removeTagFromConversation,
} from "../api";
import { MediaMessage } from "./MediaMessage";
import { ORDER_STATUS, OrderForm, orderPayload } from "./OrderForm";
import { DeliveryForm } from "./DeliveryForm";
import { Badge, Button, Icon, Modal, useUi } from "../ui";
import { money, time } from "../format";

interface Props {
  conversation: Conversation;
  onBack: () => void;
  onOpenDeliveries: () => void;
  onConversationUpdate: (updated: Partial<Conversation> & { id: number }) => void;
}

const STATUS_TEXT: Record<string, string> = { sent: "Enviada", delivered: "Entregue", read: "Lida", failed: "Falhou" };

export function ChatWindow({ conversation, onBack, onOpenDeliveries, onConversationUpdate }: Props) {
  const { notify, fail } = useUi();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const [notes, setNotes] = useState(conversation.internal_notes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [showQuick, setShowQuick] = useState(false);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [convTags, setConvTags] = useState<Tag[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [side, setSide] = useState(false);
  const [orderForm, setOrderForm] = useState<{ order?: Order } | null>(null);
  const [deliveryFor, setDeliveryFor] = useState<Order | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadOrders = () =>
    fetchOrders().then((all) => setOrders(all.filter((o) => o.contact?.id === conversation.contact.id))).catch(fail);

  useEffect(() => {
    fetchMessages(conversation.id).then(setMessages).catch(fail);
    fetchQuickReplies().then(setQuickReplies).catch(() => {});
    fetchTags().then(setAllTags).catch(() => {});
    fetchConversationTags(conversation.id).then(setConvTags).catch(() => {});
    loadOrders();

    const ws = openWebSocket(
      conversation.id,
      (msg) => {
        setMessages((prev) => {
          const exists = prev.find((m) => m.id === msg.id);
          if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
          return [...prev, msg];
        });
      },
      (typing) => setBotTyping(typing),
    );
    return () => ws.close();
  }, [conversation.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, botTyping, suggestion]);

  async function handleSend() {
    if (!text.trim() || sending) return;
    setSending(true);
    setSuggestion(null);
    try {
      await sendMessage(conversation.id, text.trim());
      setText("");
    } catch (e) {
      fail(e);
    } finally {
      setSending(false);
    }
  }

  async function handleSuggest() {
    setSuggestion(null);
    setSuggesting(true);
    try {
      setSuggestion(await suggestReply(conversation.id));
    } catch (e) {
      fail(e);
    } finally {
      setSuggesting(false);
    }
  }

  async function handleToggleMode() {
    setToggling(true);
    try {
      const r = await toggleConversationMode(conversation.id);
      onConversationUpdate({ id: conversation.id, controlled_by: r.controlled_by });
      notify(r.controlled_by === "human" ? "A conversa é sua. O assistente deixa de responder." : "O assistente volta a responder.");
    } catch (e) {
      fail(e);
    } finally {
      setToggling(false);
    }
  }

  async function handleResolve() {
    try {
      const r = await resolveConversation(conversation.id);
      onConversationUpdate({ id: conversation.id, resolved_at: r.resolved_at });
      notify(r.resolved_at ? "Conversa resolvida." : "Conversa reaberta.");
    } catch (e) {
      fail(e);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);
    try {
      await updateConversationNotes(conversation.id, notes);
      onConversationUpdate({ id: conversation.id, internal_notes: notes });
      notify("Notas guardadas.");
    } catch (e) {
      fail(e);
    } finally {
      setSavingNotes(false);
    }
  }

  async function toggleTag(tag: Tag) {
    const has = convTags.some((t) => t.id === tag.id);
    try {
      if (has) await removeTagFromConversation(conversation.id, tag.id);
      else await addTagToConversation(conversation.id, tag.id);
      setConvTags((prev) => (has ? prev.filter((t) => t.id !== tag.id) : [...prev, tag]));
    } catch (e) {
      fail(e);
    }
  }

  async function markReady(order: Order) {
    try {
      await updateOrder(order.id, orderPayload(order, { status: "delivering" }));
      notify(`Encomenda #${order.id} pronta para sair.`);
      await loadOrders();
    } catch (e) {
      fail(e);
    }
  }

  const bot = conversation.controlled_by === "bot";
  const name = conversation.contact.name ?? conversation.contact.phone;
  const order = orders.find((o) => !["delivered", "completed", "cancelled"].includes(o.status));
  const delivery = order?.delivery;
  const toReady = delivery?.status === "pending" && order!.status !== "delivering";

  return (
    <>
      <section className="chat" aria-label="Conversa">
        <header className="head">
          <button type="button" className="icon only-m" aria-label="Voltar à lista" onClick={onBack}><Icon name="back" /></button>
          <div style={{ flex: 1, minWidth: 120 }}>
            <h2>{name}</h2>
            <span className="muted" style={{ fontSize: 12 }}>{conversation.contact.phone} · {bot ? "O assistente está a responder" : "Responde a equipa"}</span>
          </div>
          <Button variant={bot ? "secondary" : "outline"} disabled={toggling} onClick={handleToggleMode}>{bot ? "Assumir conversa" : "Passar ao assistente"}</Button>
          <button type="button" className="icon side-toggle" aria-label="Ver cliente e encomenda" onClick={() => setSide(!side)}><Icon name="box" /></button>
        </header>

        <div className="scroll msgs">
          {messages.map((m) => (
            <div key={m.id} className={m.direction === "outbound" ? "msg me" : "msg"}>
              {m.type === "text" ? m.content : <MediaMessage type={m.type} mediaPath={m.media_path} content={m.content} />}
              <span className="who">{time(m.created_at)}{m.direction === "outbound" && STATUS_TEXT[m.status] ? ` · ${STATUS_TEXT[m.status]}` : ""}</span>
            </div>
          ))}
          {botTyping && <span className="muted">O assistente está a escrever…</span>}
          <div ref={bottomRef} />
        </div>

        {!conversation.window_open ? (
          <div className="sugg">
            <strong>Janela de 24 horas encerrada</strong>
            <p>O WhatsApp só deixa responder quando o cliente voltar a escrever. Para o contactar antes disso, use uma campanha com um modelo aprovado.</p>
          </div>
        ) : (
          <>
            {suggestion && (
              <div className="sugg" role="status">
                <div className="meta" style={{ color: "#8E0F74", fontWeight: 600 }}><Icon name="spark" size={18} /><span>Sugestão do assistente · reveja antes de enviar</span></div>
                <p style={{ margin: "8px 0" }}>{suggestion}</p>
                <div className="acts">
                  <Button variant="secondary" onClick={() => { setText(suggestion); setSuggestion(null); }}>Usar resposta</Button>
                  <Button onClick={handleSuggest}>Outra</Button>
                  <Button variant="ghost" onClick={() => setSuggestion(null)}>Ignorar</Button>
                </div>
              </div>
            )}
            <div className="composer">
              <textarea rows={1} aria-label="Mensagem" placeholder="Mensagem" value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }} />
              <Button disabled={suggesting} onClick={handleSuggest}><Icon name="spark" size={18} />{suggesting ? "A pensar…" : "Sugerir resposta"}</Button>
              {quickReplies.length > 0 && <Button variant="ghost" onClick={() => setShowQuick(true)}>Rápidas</Button>}
              <Button variant="primary" className="send" disabled={sending || !text.trim()} onClick={handleSend}>Enviar</Button>
            </div>
          </>
        )}
      </section>

      <aside className={side ? "side open" : "side"} aria-label="Cliente e encomenda">
        <div className="side-head">
          <h2>Cliente</h2>
          <button type="button" className="link side-toggle" onClick={() => setSide(false)}>Fechar</button>
        </div>
        <div>
          <strong>{name}</strong>
          <div className="muted">{orders.length} {orders.length === 1 ? "encomenda" : "encomendas"}</div>
        </div>
        {order ? (
          <div className="card">
            <div className="line">
              <h2>Encomenda #{order.id}</h2>
              <Badge>{toReady ? "Por preparar" : delivery?.status === "pending" ? "Pronta para sair" : ORDER_STATUS[order.status]}</Badge>
            </div>
            <div>{order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</div>
            {delivery?.address && <div className="meta"><Icon name="pin" size={16} /><span>{delivery.address}</span></div>}
            <div className="line">
              <strong>{money(order.total_amount)}</strong>
              <Badge tone={order.payment_status === "paid" ? "success" : order.payment_status === "partial" ? "peach" : "danger"}>
                {order.payment_status === "paid" ? "Pago" : order.payment_status === "partial" ? "Pago em parte" : "Por pagar"}
              </Badge>
            </div>
            {toReady && <Button variant="secondary" block onClick={() => markReady(order)}>Marcar como pronta</Button>}
            {!delivery && <Button variant="secondary" block onClick={() => setDeliveryFor(order)}>Marcar entrega</Button>}
            <div className="line">
              <button type="button" className="link" onClick={() => setOrderForm({ order })}>Editar</button>
              {delivery && <button type="button" className="link" onClick={onOpenDeliveries}>Ver nas entregas</button>}
            </div>
          </div>
        ) : (
          <div className="card"><strong>Sem encomenda em curso</strong><span className="muted">Crie uma a partir desta conversa.</span></div>
        )}
        <Button block onClick={() => setOrderForm({})}>Nova encomenda</Button>
        {allTags.length > 0 && (
          <div className="card">
            <h2>Etiquetas</h2>
            <div className="chips">
              {allTags.map((tag) => {
                const on = convTags.some((t) => t.id === tag.id);
                return (
                  <button type="button" key={tag.id} className={on ? "chip on" : "chip"} aria-pressed={on} onClick={() => toggleTag(tag)}>
                    <span className="swatch" style={{ background: tag.color }} />{tag.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="card">
          <h2>Notas internas</h2>
          <textarea className="area" rows={3} aria-label="Notas internas" placeholder="Só a equipa vê" value={notes} onChange={(e) => setNotes(e.target.value)} />
          {notes !== (conversation.internal_notes ?? "") && <Button disabled={savingNotes} onClick={handleSaveNotes}>{savingNotes ? "A guardar…" : "Guardar notas"}</Button>}
        </div>
        <Button block onClick={handleResolve}>{conversation.resolved_at ? "Reabrir conversa" : "Marcar como resolvida"}</Button>
      </aside>

      {showQuick && (
        <Modal title="Respostas rápidas" onClose={() => setShowQuick(false)}>
          {quickReplies.map((qr) => (
            <button type="button" key={qr.id} className="opt" onClick={() => { setText(qr.content); setShowQuick(false); }}>
              <strong>{qr.title}</strong><br /><span className="muted">{qr.content}</span>
            </button>
          ))}
        </Modal>
      )}
      {orderForm && (
        <OrderForm order={orderForm.order} contact={conversation.contact} conversationId={conversation.id} onClose={() => setOrderForm(null)} onSaved={() => { setOrderForm(null); loadOrders(); }} />
      )}
      {deliveryFor && <DeliveryForm order={deliveryFor} onClose={() => setDeliveryFor(null)} onSaved={() => { setDeliveryFor(null); loadOrders(); }} />}
    </>
  );
}
