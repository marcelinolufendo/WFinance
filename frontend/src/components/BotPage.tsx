import { useState } from "react";
import { fetchBotConfig, fetchWhatsAppProvider, saveBotConfig, fetchKnowledge, createKnowledge, updateKnowledge, deleteKnowledge } from "../api";
import type { BotConfig, KnowledgeEntry } from "../types";
import { Badge, Button, Chips, Field, Loading, PageHeader, Seg, useLoad, useUi } from "../ui";
import { CrudPage } from "./CrudPage";
import { Item } from "./ListPage";

const CATEGORIES: [string, string][] = [["delivery", "Entregas"], ["payment", "Pagamentos"], ["schedule", "Horários"], ["policy", "Políticas"], ["faq", "Perguntas frequentes"], ["other", "Outras"]];
const TONES: [string, string][] = [["friendly", "Amigável"], ["formal", "Formal"], ["casual", "Casual"]];
const MODELS: [string, string][] = [
  ["google/gemini-2.5-flash", "Gemini 2.5 Flash (recomendado)"],
  ["google/gemini-2.5-pro", "Gemini 2.5 Pro"],
  ["meta-llama/llama-3.3-70b-instruct", "Llama 3.3 70B"],
  ["anthropic/claude-haiku-3-5", "Claude 3.5 Haiku"],
  ["mistralai/mistral-nemo", "Mistral Nemo"],
];
type Tab = "config" | "knowledge";
type Entry = { title: string; content: string; category: string; active: boolean | "yes" | "no" };
const entry = (f: Entry) => ({ ...f, active: f.active === "yes" });

const Switch = ({ label, sub, on, onToggle }: { label: string; sub: string; on: boolean; onToggle: () => void }) => (
  <div className="line">
    <div><strong>{label}</strong><div className="muted">{sub}</div></div>
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={on ? "sw on" : "sw"} onClick={onToggle}><span /></button>
  </div>
);

export function BotPage() {
  const [tab, setTab] = useState<Tab>("config");
  const tabs = <Seg fit value={tab} onChange={setTab} options={[["config", "Configuração"], ["knowledge", "Base de conhecimento"]]} />;

  if (tab === "config") return <Config tabs={tabs} />;
  return (
    <CrudPage<KnowledgeEntry, Entry>
      title="Assistente" noun="entrada" newLabel="Nova entrada" editLabel="Editar" deleteText="Eliminar esta entrada?"
      empty="Base de conhecimento vazia. Junte informação sobre entregas, pagamentos e horários."
      header={tabs}
      sub={() => "O que o assistente sabe e pode dizer aos clientes"}
      search={(k) => `${k.title} ${k.content}`}
      load={fetchKnowledge} create={(f) => createKnowledge(entry(f))} update={(id, f) => updateKnowledge(id, entry(f))} remove={deleteKnowledge}
      blank={{ title: "", content: "", category: "faq", active: "yes" }}
      toForm={(k) => ({ title: k.title, content: k.content, category: k.category, active: k.active ? "yes" : "no" })}
      fields={[
        { key: "category", label: "Categoria", type: "chips", options: CATEGORIES },
        { key: "title", label: "Título", required: true, placeholder: "Ex.: Taxa de entrega" },
        { key: "content", label: "Conteúdo", type: "textarea", required: true },
        { key: "active", label: "Estado", type: "chips", options: [["yes", "Ativo"], ["no", "Inativo"]] },
      ]}
      render={(k, edit) => (
        <Item title={k.title} text={k.content}
          badges={<>
            <Badge tone="brand">{CATEGORIES.find(([v]) => v === k.category)?.[1] ?? k.category}</Badge>
            {!k.active && <Badge>Inativo</Badge>}
          </>}
        >
          <button type="button" className="act" onClick={edit}>Editar</button>
        </Item>
      )}
    />
  );
}

function Config({ tabs }: { tabs: React.ReactNode }) {
  const { notify, fail } = useUi();
  const [form, setForm] = useState<BotConfig | null>(null);
  const [saved, setSaved] = useState<BotConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const c = await fetchBotConfig();
    setForm(c);
    setSaved(c);
    return c;
  });
  const { data: provider } = useLoad(fetchWhatsAppProvider);
  const set = (patch: Partial<BotConfig>) => setForm((f) => f && { ...f, ...patch });

  async function save() {
    if (!form) return;
    setSaving(true);
    try {
      const c = await saveBotConfig(form);
      setForm(c);
      setSaved(c);
      notify("Configuração guardada.");
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page" aria-label="Assistente">
      <PageHeader title="Assistente" sub={saved ? (saved.enabled ? "Ligado: responde nas conversas entregues ao assistente" : "Desligado: só a equipa responde") : undefined} />
      {tabs}
      {provider === "evolution" && <p className="muted">WhatsApp ligado através da Evolution API (ligação não oficial).</p>}
      {!data || !form ? <Loading error={error} retry={reload} /> : (
        <div className="card narrow">
          <Switch label="Assistente ligado" sub="Responde automaticamente nas conversas que lhe estão entregues" on={form.enabled} onToggle={() => set({ enabled: !form.enabled })} />
          <Switch label="Criar encomendas em rascunho" sub="Quando reconhece uma encomenda na conversa" on={form.auto_create_order} onToggle={() => set({ auto_create_order: !form.auto_create_order })} />
          <Field label="Nome da loja"><input className="search" value={form.store_name} onChange={(e) => set({ store_name: e.target.value })} /></Field>
          <Chips label="Tom de voz" options={TONES} value={form.tone} onChange={(tone) => set({ tone })} />
          <Field label="Modelo">
            <select className="search" value={form.model} onChange={(e) => set({ model: e.target.value })}>
              {MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {!MODELS.some(([v]) => v === form.model) && <option value={form.model}>{form.model}</option>}
            </select>
          </Field>
          <Field label="Chave da API OpenRouter" hint="Obtém-se em openrouter.ai/keys. Deixe em branco para manter a atual.">
            <input className="search" type="password" autoComplete="off" placeholder={saved?.openrouter_api_key ? "Guardada" : "sk-or-…"}
              value={form.openrouter_api_key === "***" ? "" : form.openrouter_api_key ?? ""} onChange={(e) => set({ openrouter_api_key: e.target.value })} />
          </Field>
          <Field label="Instruções adicionais">
            <textarea className="area" rows={4} placeholder="Ex.: Perguntar sempre o nome do cliente." value={form.extra_instructions ?? ""} onChange={(e) => set({ extra_instructions: e.target.value })} />
          </Field>
          <Button variant="primary" disabled={saving} onClick={save}>{saving ? "A guardar…" : "Guardar configuração"}</Button>
        </div>
      )}
    </section>
  );
}
