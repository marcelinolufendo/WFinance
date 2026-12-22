import { useCallback, useEffect, useRef, useState } from "react";
import type { Conversation } from "./types";
import { fetchConversations, openGlobalWebSocket, getToken, clearToken } from "./api";
import type { GlobalWsEvent } from "./api";
import { ConversationList } from "./components/ConversationList";
import { ChatWindow } from "./components/ChatWindow";
import { DashboardPage } from "./components/DashboardPage";
import { OrdersPage } from "./components/OrdersPage";
import { DeliveriesPage } from "./components/DeliveriesPage";
import { CustomersPage } from "./components/CustomersPage";
import { ProductsPage } from "./components/ProductsPage";
import { ServicesPage } from "./components/ServicesPage";
import { CampaignsPage } from "./components/CampaignsPage";
import { BotPage } from "./components/BotPage";
import { LoginPage } from "./components/LoginPage";
import ReportsPage from "./components/ReportsPage";
import { BrandM, Icon, Modal, useUi } from "./ui";
import type { IconName } from "./ui";

export type Section = "home" | "chat" | "orders" | "deliveries" | "customers" | "products" | "services" | "campaigns" | "bot" | "reports";

// As quatro primeiras ficam na barra do telemóvel; as restantes em "Mais"
const MAIN: [Section, string, IconName][] = [
  ["home", "Painel", "home"],
  ["chat", "Conversas", "chat"],
  ["orders", "Encomendas", "orders"],
  ["deliveries", "Entregas", "deliveries"],
];
const REST: [Section, string, IconName][] = [
  ["customers", "Clientes", "customers"],
  ["products", "Produtos", "products"],
  ["services", "Serviços", "services"],
  ["campaigns", "Campanhas", "campaigns"],
  ["bot", "Assistente", "bot"],
  ["reports", "Relatórios", "reports"],
];

function playBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // browser sem suporte a AudioContext
  }
}

export default function App() {
  const { fail } = useUi();
  const [loggedIn, setLoggedIn] = useState(!!getToken());
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("home");
  const [deliveryTab, setDeliveryTab] = useState<0 | 1>(0);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [unread, setUnread] = useState<Record<number, number>>({});
  const [more, setMore] = useState(false);
  const selectedIdRef = useRef<number | null>(null);
  selectedIdRef.current = section === "chat" ? selectedId : null;

  useEffect(() => {
    if (!loggedIn) return;
    fetchConversations("all").then(setConversations).catch(fail);
  }, [loggedIn, fail]);

  const handleGlobalEvent = useCallback((evt: GlobalWsEvent) => {
    if (evt.type !== "new_message") return;
    const { conversation_id, contact, controlled_by, preview } = evt;

    setConversations(prev => {
      const existing = prev.find(c => c.id === conversation_id);
      const updated: Conversation = existing
        ? {
            ...existing,
            contact: { ...existing.contact, ...contact },
            controlled_by,
            last_message_preview: evt.last_message_preview ?? preview ?? null,
            updated_at: new Date().toISOString(),
            // mensagem do cliente abre a janela de 24h e reabre a conversa
            ...(evt.direction === "inbound" ? { window_open: true, resolved_at: null } : {}),
          }
        : {
            id: conversation_id,
            contact: { id: contact.id, phone: contact.phone, name: contact.name },
            controlled_by,
            window_open: true,
            last_message_preview: evt.last_message_preview ?? preview ?? null,
            resolved_at: null,
            internal_notes: null,
            updated_at: new Date().toISOString(),
          };
      const without = prev.filter(c => c.id !== conversation_id);
      return [updated, ...without];
    });

    if (evt.direction === "inbound" && selectedIdRef.current !== conversation_id) {
      setUnread(prev => ({ ...prev, [conversation_id]: (prev[conversation_id] ?? 0) + 1 }));
      playBeep();
    }
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    const ws = openGlobalWebSocket(handleGlobalEvent);
    return () => ws.close();
  }, [loggedIn, handleGlobalEvent]);

  function go(next: Section) {
    setSection(next);
    setDeliveryTab(0);
    setMore(false);
  }

  function selectConversation(id: number) {
    setSelectedId(id);
    setUnread(prev => ({ ...prev, [id]: 0 }));
    go("chat");
  }

  function openChat(contactId: number) {
    const conv = conversations.find(c => c.contact.id === contactId);
    if (conv) selectConversation(conv.id);
    else fail(new Error("Este cliente ainda não tem conversa."));
  }

  function handleLogin(username: string) {
    setCurrentUser(username);
    setLoggedIn(true);
    go("home");
  }

  function handleLogout() {
    clearToken();
    setLoggedIn(false);
    setCurrentUser(null);
    setSelectedId(null);
    setConversations([]);
    setMore(false);
  }

  if (!loggedIn) return <LoginPage onLogin={handleLogin} />;

  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const totalUnread = Object.values(unread).reduce((s, n) => s + n, 0);
  const inChat = section === "chat" && selected;

  const navButton = ([key, label, icon]: [Section, string, IconName]) => (
    <button type="button" key={key} className={section === key ? "nav on" : "nav"} aria-current={section === key ? "page" : undefined} onClick={() => go(key)}>
      <Icon name={icon} />
      <span>{label}</span>
      {key === "chat" && totalUnread > 0 && <span className="dot">{totalUnread > 99 ? "99+" : totalUnread}</span>}
    </button>
  );

  return (
    <div className={inChat ? "app in-chat" : "app"}>
      <nav className="rail" aria-label="Menu principal">
        <div className="brand">
          <img src="/wfinance-simbolo.svg" alt="" width="40" height="40" />
          <span>WFinance</span>
        </div>
        {MAIN.map(navButton)}
        <div className="rest">{REST.map(navButton)}</div>
        <button type="button" className="nav out" onClick={handleLogout} title={currentUser ? `Sair (${currentUser})` : "Sair"}>
          <Icon name="logout" /><span>Sair</span>
        </button>
        <button type="button" className={REST.some(([k]) => k === section) ? "nav more on" : "nav more"} onClick={() => setMore(true)}>
          <Icon name="more" /><span>Mais</span>
        </button>
      </nav>

      <main className="main">
        {section === "chat" && (
          <>
            <ConversationList conversations={conversations} selectedId={selectedId} onSelect={selectConversation} unread={unread} />
            {selected ? (
              <ChatWindow
                key={selected.id}
                conversation={selected}
                onBack={() => setSelectedId(null)}
                onOpenDeliveries={() => go("deliveries")}
                onConversationUpdate={(updated) => setConversations(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c))}
              />
            ) : (
              <div className="chat placeholder"><BrandM /><span className="muted">Escolha uma conversa</span></div>
            )}
          </>
        )}
        {section === "home" && <DashboardPage conversations={conversations} onGo={go} onReady={() => { go("deliveries"); setDeliveryTab(1); }} />}
        {section === "orders" && <OrdersPage />}
        {section === "deliveries" && <DeliveriesPage onOpenChat={openChat} initialTab={deliveryTab} />}
        {section === "customers" && <CustomersPage onOpenChat={openChat} />}
        {section === "products" && <ProductsPage />}
        {section === "services" && <ServicesPage />}
        {section === "campaigns" && <CampaignsPage />}
        {section === "bot" && <BotPage />}
        {section === "reports" && <ReportsPage onProducts={() => go("products")} />}
      </main>

      {more && (
        <Modal title="Mais" onClose={() => setMore(false)}>
          {REST.map(([key, label]) => <button type="button" key={key} className="opt" onClick={() => go(key)}>{label}</button>)}
          <button type="button" className="opt" onClick={handleLogout}>Sair</button>
        </Modal>
      )}
    </div>
  );
}
