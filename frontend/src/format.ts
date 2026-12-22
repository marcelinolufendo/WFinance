export const money = (n: number | null | undefined) =>
  n == null ? "—" : `${n.toLocaleString("pt-AO")} AOA`;

// O servidor guarda as datas de registo em UTC, sem indicar o fuso
export const serverDate = (s: string) => new Date(/[Z+]/.test(s) ? s : `${s}Z`);

// Horas marcadas (entregas, campanhas) são hora local, tal como foram escritas
export const localInput = (s: string | null) => (s ? s.slice(0, 16) : "");

export const hour = (s: string | null) => (s ? s.slice(11, 16) : "Sem hora");
export const shortDay = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const day = (s: string) => serverDate(s).toLocaleDateString("pt-AO");
export const time = (s: string) =>
  serverDate(s).toLocaleTimeString("pt-AO", { hour: "2-digit", minute: "2-digit" });

export function todayKey(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
