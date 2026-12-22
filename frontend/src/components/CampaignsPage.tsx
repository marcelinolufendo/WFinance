import { useState } from "react";
import { createCampaign, deleteCampaign, fetchCampaigns, sendCampaign, updateCampaign } from "../api";
import type { Campaign } from "../types";
import { Badge, useUi } from "../ui";
import type { Tone } from "../ui";
import { localInput } from "../format";
import { CrudPage } from "./CrudPage";
import { Item } from "./ListPage";

type Form = Omit<Campaign, "id" | "created_at" | "updated_at">;
const STATUS: Record<Campaign["status"], [string, Tone]> = { draft: ["Rascunho", "neutral"], active: ["Ativa", "success"], paused: ["Pausada", "peach"], ended: ["Terminada", "danger"] };
const SEGMENTS: [string, string][] = [["", "Todos"], ["lead", "Leads"], ["regular", "Regulares"], ["vip", "VIP"], ["inactive", "Inativos"]];
const BLANK: Form = { name: "", description: "", message_template: "", status: "draft", starts_at: null, ends_at: null, template_name: null, template_language: "pt_BR", sent_count: 0, target_segment: null };
const clean = (f: Form): Form => ({ ...f, template_name: f.template_name?.trim() || null, target_segment: f.target_segment || null });
const date = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

export function CampaignsPage() {
  const { notify, fail, confirm } = useUi();
  const [sending, setSending] = useState<number | null>(null);

  async function send(c: Campaign, reload: () => Promise<void>) {
    const who = c.target_segment ? `ao segmento "${SEGMENTS.find(([v]) => v === c.target_segment)?.[1] ?? c.target_segment}"` : "a todos os clientes com telefone";
    if (!(await confirm({ title: `Enviar "${c.name}"?`, text: `Vai ${who}. Uma mensagem enviada não se pode anular.`, label: "Sim, enviar agora" }))) return;
    setSending(c.id);
    try {
      const r = await sendCampaign(c.id, c.target_segment ?? undefined);
      notify(`Envio terminado: ${r.sent} de ${r.total_contacts} enviadas, ${r.failed} falharam, ${r.skipped} ignoradas (fora das 24h, sem modelo).`);
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setSending(null);
    }
  }

  return (
    <CrudPage<Campaign, Form>
      title="Campanhas" noun="campanha" newLabel="Nova campanha" editLabel="Editar" deleteText="Eliminar campanha?" empty="Ainda não há campanhas."
      sub={() => "Mensagens enviadas por WhatsApp"}
      load={fetchCampaigns} create={(f) => createCampaign(clean(f))} update={(id, f) => updateCampaign(id, clean(f))} remove={deleteCampaign}
      blank={BLANK}
      toForm={({ id, created_at, updated_at, ...c }) => ({ ...c, description: c.description ?? "", message_template: c.message_template ?? "", starts_at: localInput(c.starts_at) || null, ends_at: localInput(c.ends_at) || null, target_segment: c.target_segment ?? "" })}
      fields={[
        { key: "name", label: "Nome", required: true },
        { key: "description", label: "Descrição", type: "textarea" },
        { key: "message_template", label: "Mensagem", type: "textarea", placeholder: "Texto que será enviado aos clientes" },
        { key: "template_name", label: "Modelo aprovado na Meta", hint: "Necessário para clientes fora da janela de 24 horas." },
        { key: "template_language", label: "Idioma do modelo" },
        { key: "target_segment", label: "Quem recebe", type: "chips", options: SEGMENTS },
        { key: "status", label: "Estado", type: "chips", options: Object.entries(STATUS).map(([v, [l]]) => [v, l]) },
        { key: "starts_at", label: "Início", type: "datetime-local" },
        { key: "ends_at", label: "Fim", type: "datetime-local" },
      ]}
      render={(c, edit, reload) => (
        <Item title={c.name} text={c.message_template || c.description}
          badges={<Badge tone={STATUS[c.status][1]}>{STATUS[c.status][0]}</Badge>}
          meta={[
            `Para: ${SEGMENTS.find(([v]) => v === (c.target_segment ?? ""))?.[1] ?? c.target_segment}`,
            `${c.sent_count} enviadas`,
            c.template_name ? `Modelo ${c.template_name}` : "Sem modelo: só chega a quem escreveu nas últimas 24h",
            c.starts_at && `Início ${date(c.starts_at)}`,
            c.ends_at && `Fim ${date(c.ends_at)}`,
          ].filter(Boolean).join(" · ")}
        >
          <button type="button" className="act prim" disabled={sending === c.id || (!c.message_template && !c.template_name)} onClick={() => send(c, reload)}>{sending === c.id ? "A enviar…" : "Enviar"}</button>
          <button type="button" className="act quiet" onClick={edit}>Editar</button>
        </Item>
      )}
    />
  );
}
