/**
 * Painel de uso por agente: janelas (5 h, semana, 30 dias…), quando renovam e créditos extras.
 * Ver specs/005-barra-lateral-limpa (História 4). Puro (testado direto no Node).
 */

export type Janela = { nome: string; pct: number; renovaEm?: number /* epoch s */ };
export type Uso = {
  janelas: Janela[];
  /** Créditos extras / uso além do plano, em português. */
  extras?: string;
  plano?: string;
  /** Quando o agente informou (epoch ms). */
  em: number;
};

const NOME_JANELA: Record<string, string> = { five_hour: "5 horas", seven_day: "Semana", seven_day_opus: "Semana (Opus)", seven_day_sonnet: "Semana (Sonnet)" };

const pct = (x: unknown) => {
  const n = Number(x);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n <= 1 ? n * 100 : n)));
};

/** Claude: `rate_limit_info` do evento `rate_limit_event` (stream-json). */
export function usoClaude(info: any, agora = Date.now()): Uso | null {
  if (!info) return null;
  const janelas: Janela[] = [];
  const w = info.unifiedWindows ?? {};
  for (const k of ["five_hour", "seven_day", "seven_day_opus", "seven_day_sonnet"]) {
    if (w[k]?.utilization != null) janelas.push({ nome: NOME_JANELA[k], pct: pct(w[k].utilization), renovaEm: w[k].resetsAt });
  }
  for (const [k, v] of Object.entries<any>(w)) {
    if (!(k in NOME_JANELA) && v?.utilization != null) janelas.push({ nome: k.replace(/_/g, " "), pct: pct(v.utilization), renovaEm: v.resetsAt });
  }
  if (!janelas.length && info.resetsAt) janelas.push({ nome: NOME_JANELA[info.rateLimitType] ?? "Limite", pct: info.status === "allowed" ? 0 : 100, renovaEm: info.resetsAt });
  let extras: string | undefined;
  if (info.isUsingOverage) extras = "Usando créditos extras agora";
  else if (info.overageStatus === "allowed") extras = "Créditos extras disponíveis";
  else if (info.overageDisabledReason === "out_of_credits") extras = "Sem créditos extras";
  else if (info.overageStatus === "rejected") extras = "Créditos extras desligados";
  return janelas.length ? { janelas, extras, em: agora } : null;
}

/** Nome de uma janela pelo tamanho em minutos (Codex). */
export function nomeJanela(min: number): string {
  if (min === 300) return "5 horas";
  if (min === 10080) return "Semana";
  if (min >= 43000 && min <= 44700) return "30 dias";
  if (min === 1440) return "1 dia";
  if (min % 1440 === 0) return `${min / 1440} dias`;
  if (min % 60 === 0) return `${min / 60} horas`;
  return `${min} min`;
}

const PLANO: Record<string, string> = { free: "plano grátis", plus: "Plus", pro: "Pro", team: "Team", business: "Business", enterprise: "Enterprise", edu: "Edu" };

/** Codex: `rate_limits` do último `token_count` nos logs (`~/.codex/sessions`). */
export function usoCodex(rl: any, em = Date.now()): Uso | null {
  if (!rl) return null;
  const janelas: Janela[] = [];
  for (const j of [rl.primary, rl.secondary]) {
    if (j?.used_percent != null) {
      const renova = j.resets_at ?? (j.resets_in_seconds != null ? Math.round(em / 1000) + j.resets_in_seconds : undefined);
      janelas.push({ nome: j.window_minutes ? nomeJanela(j.window_minutes) : "Limite", pct: pct(j.used_percent), renovaEm: renova });
    }
  }
  const c = rl.credits;
  let extras: string | undefined;
  if (c?.unlimited) extras = "Créditos ilimitados";
  else if (c?.has_credits) extras = c.balance != null ? `Créditos: ${c.balance}` : "Tem créditos extras";
  else if (c) extras = "Sem créditos extras";
  return janelas.length ? { janelas, extras, plano: PLANO[rl.plan_type] ?? rl.plan_type ?? undefined, em } : null;
}

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dois = (n: number) => String(n).padStart(2, "0");

/** "às 14:00", "amanhã 09:00", "sex 18:00", "23/12". */
export function quandoRenova(ts: number, agora = Date.now()): string {
  const d = new Date(ts * 1000);
  const h = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
  const hoje = new Date(agora);
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dia(d) - dia(hoje)) / 86_400_000);
  if (diff <= 0) return `às ${h}`;
  if (diff === 1) return `amanhã ${h}`;
  if (diff < 7) return `${DIAS[d.getDay()]} ${h}`;
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
}

/** "agora", "há 5 min", "há 2 h", "há 3 dias". */
export function haQuanto(ms: number, agora = Date.now()): string {
  const s = (agora - ms) / 1000;
  if (s < 90) return "agora";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} dias`;
}

/** Janela já renovou desde que foi lida? Então o número antigo não vale mais. */
export const renovou = (j: Janela, agora = Date.now()) => j.renovaEm != null && j.renovaEm * 1000 <= agora;

/** O que mostrar para agentes sem informação de uso. */
export function semUso(agente: string): string {
  if (agente === "opencode") return "Modelos grátis: o OpenCode não informa limite.";
  if (agente === "agy") return "O Antigravity não informa o uso.";
  if (agente === "codex") return "Use o Codex uma vez para ver os limites.";
  return "Os limites aparecem depois da primeira resposta.";
}
