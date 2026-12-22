import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const PATHS = {
  home: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  chat: "M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.3A8.4 8.4 0 1 1 21 11.5z",
  orders: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  deliveries: "M3 6h11v10H3zM14 9h4l3 3v4h-7M7 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4M17 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  customers: "M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6",
  products: "M3 12V3h9l9 9-9 9zM8 8h.01",
  services: "M14.5 6a4 4 0 0 0 5 5L11 19.5a2.1 2.1 0 0 1-3-3L16.5 8z",
  campaigns: "M3 10v4h4l9 5V5l-9 5zM19 9a4 4 0 0 1 0 6",
  bot: "M5 9h14v10H5zM12 5v4M9 14h.01M15 14h.01M2 13v3M22 13v3",
  reports: "M4 4v16h16M8 16v-5M12 16V8M16 16v-3",
  logout: "M9 4H5v16h4M15 8l4 4-4 4M19 12H9",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  back: "M15 18l-6-6 6-6",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16v4M21 18h-4",
  box: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  pin: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21a8 8 0 0 1 16 0",
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  block?: boolean;
};
export function Button({ variant = "outline", block, className = "", ...props }: ButtonProps) {
  return <button type="button" {...props} className={`btn btn-${variant} ${block ? "btn-block" : ""} ${className}`} />;
}

export type Tone = "brand" | "peach" | "neutral" | "success" | "danger";
export const Badge = ({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`badge badge-${tone}`}>{children}</span>
);

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);
  return (
    <div className="veil">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="side-head">
          <h2>{title}</h2>
          <button type="button" className="icon" aria-label="Fechar" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="field">
    <span className="lbl">{label}</span>
    {children}
    {hint && <span className="muted" style={{ fontSize: 12 }}>{hint}</span>}
  </label>
);

export function Chips<T extends string>({ label, options, value, onChange }: {
  label?: string;
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      {label && <span className="lbl">{label}</span>}
      <div className="chips" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button type="button" key={v || "none"} className={value === v ? "chip on" : "chip"} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange, fit }: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
  fit?: boolean;
}) {
  return (
    <div className={fit ? "seg fit" : "seg"}>
      {options.map(([v, text]) => (
        <button type="button" key={v} className={value === v ? "on" : ""} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export const BrandM = () => <img className="brand-m" src="/wfinance-logo.svg" alt="WFinance" />;

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ph">
      <BrandM />
      <div style={{ flex: "1 1 220px" }}>
        <h1>{title}</h1>
        {sub && <span className="muted">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

export const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) => (
  <div className="card">
    <span className="muted">{label}</span>
    <span className="num">{value}</span>
    {sub && <span className="muted" style={{ fontSize: 12 }}>{sub}</span>}
  </div>
);

export function BarChart({ title, data, format }: {
  title: string;
  data: { label: string; value: number }[];
  format: (v: number) => string;
}) {
  const [table, setTable] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="card">
      <div className="line">
        <h2>{title}</h2>
        <button type="button" className="link" onClick={() => setTable(!table)}>{table ? "Ver gráfico" : "Ver tabela"}</button>
      </div>
      <span className="muted" aria-live="polite">{picked ?? `Total: ${format(total)}`}</span>
      {table ? (
        <div className="table">
          {data.map((d) => <div className="line" key={d.label}><span>{d.label}</span><strong>{format(d.value)}</strong></div>)}
        </div>
      ) : (
        <div className="chart">
          {data.map((d, i) => {
            const tip = `${d.label}: ${format(d.value)}`;
            return (
              <button type="button" className="bar" key={d.label} aria-label={tip} title={tip} onClick={() => setPicked(tip)} onMouseEnter={() => setPicked(tip)} onMouseLeave={() => setPicked(null)}>
                <span className="fill" style={{ height: `${(d.value / max) * 100}%` }} />
                <span className="tick">{data.length <= 7 || i % 7 === 0 ? d.label : ""}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Avisos e confirmações (substituem os alert/confirm do browser)
// ---------------------------------------------------------------------------

type ToastData = { text: string; undo?: () => Promise<void> | void };
type ConfirmData = { title: string; text: string; label: string };
type Ui = {
  notify: (text: string, undo?: ToastData["undo"]) => void;
  fail: (e: unknown) => void;
  confirm: (c: ConfirmData) => Promise<boolean>;
};
const UiContext = createContext<Ui | null>(null);
export const useUi = () => useContext(UiContext)!;

export function UiProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const [ask, setAsk] = useState<(ConfirmData & { done: (ok: boolean) => void }) | null>(null);

  const notify = useCallback<Ui["notify"]>((text, undo) => setToast({ text, undo }), []);
  const fail = useCallback<Ui["fail"]>((e) => setToast({ text: e instanceof Error ? e.message : "A operação falhou" }), []);
  const confirm = useCallback<Ui["confirm"]>((c) => new Promise((done) => setAsk({ ...c, done })), []);
  const [value] = useState<Ui>(() => ({ notify, fail, confirm }));

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 10000 : 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const answer = (ok: boolean) => {
    ask?.done(ok);
    setAsk(null);
  };

  return (
    <UiContext.Provider value={value}>
      {children}
      {ask && (
        <Modal title={ask.title} onClose={() => answer(false)}>
          <span className="muted">{ask.text}</span>
          <Button variant="secondary" onClick={() => answer(true)}>{ask.label}</Button>
          <Button variant="ghost" onClick={() => answer(false)}>Voltar</Button>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" className="link" onClick={async () => {
              const undo = toast.undo!;
              setToast(null);
              try { await undo(); notify("Anulado."); } catch (e) { fail(e); }
            }}>Anular</button>
          )}
          <button type="button" className="link" onClick={() => setToast(null)}>Fechar</button>
        </div>
      )}
    </UiContext.Provider>
  );
}

// Carrega uma lista e volta a carregar a pedido; os erros aparecem como aviso
export function useLoad<T>(fetcher: () => Promise<T>) {
  const { fail } = useUi();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const fn = useRef(fetcher);
  const reload = useCallback(async () => {
    try {
      setData(await fn.current());
      setError(false);
    } catch (e) {
      setError(true);
      fail(e);
    }
  }, [fail]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

export function Loading({ error, retry }: { error: boolean; retry: () => void }) {
  return (
    <div className="loading">
      {error ? <>Não foi possível carregar. <button type="button" className="link" onClick={retry}>Tentar de novo</button></> : "A carregar…"}
    </div>
  );
}
