import { useState } from "react";
import type { ReactNode } from "react";
import { Button, Chips, Field, Loading, Modal, PageHeader, useLoad, useUi } from "../ui";

export type FieldDef<F> = {
  key: keyof F & string;
  label: string;
  type?: "text" | "textarea" | "number" | "datetime-local" | "chips";
  options?: [string, string][];
  required?: boolean;
  placeholder?: string;
  hint?: string;
};

// Lista + formulário, igual para produtos, serviços, campanhas e base de conhecimento
export function CrudPage<T extends { id: number }, F extends object>({
  title, sub, noun, newLabel, editLabel, deleteText, empty, search, load, fields, blank, toForm, create, update, remove, render, header,
}: {
  title: string;
  sub: (items: T[]) => string;
  noun: string;
  newLabel: string;
  editLabel: string;
  deleteText: string;
  empty: string;
  search?: (item: T) => string;
  load: () => Promise<T[]>;
  fields: FieldDef<F>[];
  blank: F;
  toForm: (item: T) => F;
  create: (data: F) => Promise<unknown>;
  update: (id: number, data: F) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
  render: (item: T, edit: () => void, reload: () => Promise<void>) => ReactNode;
  header?: ReactNode;
}) {
  const { notify, fail, confirm } = useUi();
  const { data, error, reload } = useLoad(load);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ id: number | null; form: F } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!data) return <section className="page"><Loading error={error} retry={reload} /></section>;
  const q = query.trim().toLowerCase();
  const shown = data.filter((i) => !search || !q || search(i).toLowerCase().includes(q));
  const set = (key: string, value: unknown) => setEditing((e) => e && { ...e, form: { ...e.form, [key]: value } });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const missing = fields.filter((f) => f.required && !String(editing.form[f.key] ?? "").trim());
    if (missing.length) return notify(`Falta preencher: ${missing.map((f) => f.label.toLowerCase()).join(", ")}.`);
    setSaving(true);
    try {
      if (editing.id) await update(editing.id, editing.form);
      else await create(editing.form);
      setEditing(null);
      notify("Guardado.");
      await reload();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  async function del(id: number) {
    if (!(await confirm({ title: deleteText, text: "Não se pode anular.", label: "Sim, eliminar" }))) return;
    try {
      await remove(id);
      setEditing(null);
      notify("Eliminado.");
      await reload();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <section className="page" aria-label={title}>
      <PageHeader title={title} sub={sub(data)}>
        <Button variant="primary" onClick={() => setEditing({ id: null, form: blank })}>{newLabel}</Button>
      </PageHeader>
      {header}
      {search && <input className="search" style={{ maxWidth: 360 }} type="search" aria-label="Procurar" placeholder="Procurar" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="rows">
        {shown.map((item) => <div key={item.id}>{render(item, () => setEditing({ id: item.id, form: toForm(item) }), reload)}</div>)}
      </div>
      {shown.length === 0 && <p className="empty">{data.length ? "Sem resultados." : empty}</p>}

      {editing && (
        <Modal title={editing.id ? `${editLabel} ${noun}` : newLabel} onClose={() => setEditing(null)}>
          <form className="menu" style={{ gap: 14 }} onSubmit={save}>
            {fields.map((f) => {
              const value = editing.form[f.key];
              const label = f.required ? `${f.label} *` : f.label;
              if (f.type === "chips") return <Chips key={f.key} label={label} options={f.options!} value={String(value)} onChange={(v) => set(f.key, v)} />;
              return (
                <Field key={f.key} label={label} hint={f.hint}>
                  {f.type === "textarea" ? (
                    <textarea className="area" rows={3} placeholder={f.placeholder} value={String(value ?? "")} onChange={(e) => set(f.key, e.target.value)} />
                  ) : (
                    <input className="search" type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} step={f.type === "number" ? "any" : undefined} placeholder={f.placeholder} value={String(value ?? "")}
                      onChange={(e) => set(f.key, f.type === "number" ? (e.target.value === "" ? null : +e.target.value) : f.type === "datetime-local" ? e.target.value || null : e.target.value)} />
                  )}
                </Field>
              );
            })}
            <div className="acts">
              <Button variant="primary" type="submit" disabled={saving}>{saving ? "A guardar…" : "Guardar"}</Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
              {editing.id && <button type="button" className="link danger" onClick={() => del(editing.id!)}>Eliminar</button>}
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
