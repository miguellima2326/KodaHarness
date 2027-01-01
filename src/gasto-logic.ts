/**
 * Tokens e custo por sessão (specs/008): somar o que cada agente informa, contexto usado,
 * textos e o registro diário para a tela Uso. Puro (testado direto no Node).
 *
 * Claude (verificado): `usage` do resultado é do turno; `total_cost_usd` e `modelUsage` são
 * acumulados pelo processo, e zeram quando o processo reinicia (retomar a sessão).
 */

import { raizDoProjeto } from "./projeto-logic.ts";
import { fmtVelocidade } from "./ritmo-logic.ts";

export type Gasto = {
  entrada: number;
  saida: number;
  cacheLido: number;
  cacheCriado: number;
  raciocinio: number;
  /** Custo em dólar informado pelo agente (sem tabela de preços no Koda). */
  custo?: number;
  /** Custo acumulado que o processo atual já informou (para somar só a diferença). */
  custoProcesso?: number;
  /** Conta de assinatura: o custo é o equivalente na API. */
  assinatura?: boolean;
  contexto?: { usado: number; janela: number };
  modelo?: string;
  /** Tamanho do contexto logo depois de um /compact (vale até o próximo turno terminar). */
  posCompact?: number;
  turnos: number;
  /** Tokens por segundo do último turno que deu para medir (specs/027). */
  velocidade?: number;
  ultimo?: { tokens: number; custo?: number };
  em: number;
  /** Antigravity: totais já contados (ele informa o acumulado da conversa). */
  agy?: { entrada: number; saida: number; cacheLido: number; raciocinio: number };
};

export const vazio = (): Gasto => ({ entrada: 0, saida: 0, cacheLido: 0, cacheCriado: 0, raciocinio: 0, turnos: 0, em: 0 });
export const totalTokens = (g: Pick<Gasto, "entrada" | "saida" | "cacheLido" | "cacheCriado">) => g.entrada + g.saida + g.cacheLido + g.cacheCriado;
export const temDados = (g?: Gasto) => !!g && (g.turnos > 0 || g.custo != null || !!g.contexto);

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Resultado de um turno do Claude (`type: "result"`). */
export function somarClaude(g0: Gasto | undefined, r: any, agora = Date.now()): Gasto {
  const g = { ...(g0 ?? vazio()) };
  const u = r?.usage ?? {};
  const t = { entrada: n(u.input_tokens), saida: n(u.output_tokens), cacheLido: n(u.cache_read_input_tokens), cacheCriado: n(u.cache_creation_input_tokens) };
  g.entrada += t.entrada; g.saida += t.saida; g.cacheLido += t.cacheLido; g.cacheCriado += t.cacheCriado;
  g.raciocinio += n(u.output_tokens_details?.thinking_tokens);
  let custoTurno: number | undefined;
  if (typeof r?.total_cost_usd === "number") {
    const antes = g.custoProcesso ?? 0;
    const turno: number = r.total_cost_usd >= antes ? r.total_cost_usd - antes : r.total_cost_usd;
    custoTurno = turno;
    g.custo = (g.custo ?? 0) + turno;
    g.custoProcesso = r.total_cost_usd;
  }
  // Contexto: a última chamada do turno (o que o modelo "viu" por último) contra a janela do modelo.
  const it = Array.isArray(u.iterations) && u.iterations.length ? u.iterations[u.iterations.length - 1] : u;
  const usado = n(it.input_tokens) + n(it.cache_read_input_tokens) + n(it.cache_creation_input_tokens) + n(it.output_tokens);
  const modelos = Object.entries(r?.modelUsage ?? {}) as [string, any][];
  const principal = modelos.sort((a, b) => n(b[1]?.outputTokens) - n(a[1]?.outputTokens))[0];
  if (principal) g.modelo = principal[0];
  const janela = n(principal?.[1]?.contextWindow);
  if (janela && usado) g.contexto = { usado, janela };
  // Turno de /compact: o resultado conta a conversa antiga; o contexto real é o de depois.
  if (g.posCompact != null) {
    if (g.contexto) g.contexto = { ...g.contexto, usado: g.posCompact };
    delete g.posCompact;
  }
  g.turnos += 1;
  g.ultimo = { tokens: totalTokens(t), custo: custoTurno };
  g.em = agora;
  return g;
}

/** Claude `compact_boundary`: guarda o tamanho do contexto depois de compactar. */
export function compactou(g: Gasto | undefined, meta: any): Gasto | undefined {
  const pos = n(meta?.post_tokens);
  if (!g || !pos) return g;
  return { ...g, posCompact: pos, contexto: g.contexto ? { ...g.contexto, usado: pos } : g.contexto };
}

/** O processo do agente (re)começou: o próximo custo acumulado parte do zero. */
export const novoProcesso = (g?: Gasto): Gasto | undefined => (g ? { ...g, custoProcesso: 0 } : g);

/** ACP `usage_update`: contexto usado/janela e custo acumulado da sessão. */
export function usoAcp(g0: Gasto | undefined, u: any, agora = Date.now()): Gasto {
  const g = { ...(g0 ?? vazio()) };
  const usado = n(u?.used), janela = n(u?.size);
  if (janela) g.contexto = { usado, janela };
  const c = u?.cost;
  if (c && typeof c.amount === "number" && (!c.currency || c.currency === "USD")) g.custo = c.amount;
  g.em = agora;
  return g;
}

/** ACP: `usage` na resposta do `session/prompt` (tokens do turno). */
export function promptAcp(g0: Gasto | undefined, u: any, agora = Date.now()): Gasto {
  const g = { ...(g0 ?? vazio()) };
  if (u && typeof u === "object") {
    const t = { entrada: n(u.inputTokens), saida: n(u.outputTokens), cacheLido: n(u.cachedReadTokens), cacheCriado: n(u.cachedWriteTokens) };
    g.entrada += t.entrada; g.saida += t.saida; g.cacheLido += t.cacheLido; g.cacheCriado += t.cacheCriado;
    g.raciocinio += n(u.thoughtTokens);
    g.ultimo = { tokens: n(u.totalTokens) || totalTokens(t) };
  }
  g.turnos += 1;
  g.em = agora;
  return g;
}

/** Antigravity: `result.usage` é o acumulado da conversa, mesmo depois de reiniciar (verificado). Soma a diferença. */
export function somarAgy(g0: Gasto | undefined, u: any, agora = Date.now()): Gasto {
  const g = { ...(g0 ?? vazio()) };
  const agy = { entrada: n(u?.input_tokens), saida: n(u?.output_tokens), cacheLido: n(u?.cache_read_tokens), raciocinio: n(u?.thinking_tokens) };
  const antes = g.agy && g.agy.entrada <= agy.entrada && g.agy.saida <= agy.saida ? g.agy : { entrada: 0, saida: 0, cacheLido: 0, raciocinio: 0 };
  const t = { entrada: agy.entrada - antes.entrada, saida: agy.saida - antes.saida, cacheLido: Math.max(0, agy.cacheLido - antes.cacheLido), cacheCriado: 0 };
  g.entrada += t.entrada; g.saida += t.saida; g.cacheLido += t.cacheLido;
  g.raciocinio += Math.max(0, agy.raciocinio - antes.raciocinio);
  g.agy = agy;
  g.turnos += 1;
  g.ultimo = { tokens: totalTokens(t) };
  g.em = agora;
  return g;
}

/** Codex: `info` do último `token_count` do histórico (totais acumulados da sessão). */
export function codexInfo(g0: Gasto | undefined, info: any, agora = Date.now()): Gasto | undefined {
  const tot = info?.total_token_usage;
  if (!tot) return g0;
  const g = { ...(g0 ?? vazio()) };
  const cache = n(tot.cached_input_tokens);
  g.entrada = Math.max(0, n(tot.input_tokens) - cache);
  g.cacheLido = cache;
  g.cacheCriado = n(tot.cache_write_input_tokens);
  g.saida = n(tot.output_tokens);
  g.raciocinio = n(tot.reasoning_output_tokens);
  const ult = info.last_token_usage;
  if (ult) g.ultimo = { tokens: n(ult.total_tokens) };
  const janela = n(info.model_context_window);
  if (janela && ult) g.contexto = { usado: n(ult.input_tokens) + n(ult.output_tokens), janela };
  g.turnos = Math.max(g.turnos, 1);
  g.em = agora;
  return g;
}

/* ---------------- textos ---------------- */

export function fmtTokens(v: number): string {
  if (v < 1000) return String(Math.round(v));
  if (v < 1e6) return `${(v / 1000).toFixed(v < 10000 ? 1 : 0).replace(".", ",").replace(",0", "")} mil`;
  return `${(v / 1e6).toFixed(1).replace(".", ",").replace(",0", "")} mi`;
}

export function fmtCusto(v: number): string {
  if (v > 0 && v < 0.01) return "< US$ 0,01";
  return `US$ ${v.toFixed(2).replace(".", ",")}`;
}

export const pctContexto = (g?: Gasto) => (g?.contexto && g.contexto.janela ? Math.min(100, Math.round((g.contexto.usado / g.contexto.janela) * 100)) : null);
export const LIMITE_CONTEXTO = 80;

/** A velocidade medida entra no gasto; sem medida, fica a anterior. */
export const comVelocidade = (g: Gasto, v?: number): Gasto => (v === undefined ? g : { ...g, velocidade: v });

/** Linha curta do cabeçalho: "1,2 mi tokens · US$ 0,42 · contexto 62% · 48 t/s". `aoVivo` é a estimativa do turno em andamento. */
export function resumoGasto(g?: Gasto, aoVivo?: number): string {
  const velocidade = aoVivo !== undefined ? `~${fmtVelocidade(aoVivo)}` : g?.velocidade ? fmtVelocidade(g.velocidade) : undefined;
  if (!temDados(g)) return velocidade ?? "";
  const partes: string[] = [];
  const t = totalTokens(g!);
  if (t) partes.push(`${fmtTokens(t)} tokens`);
  if (g!.custo != null) partes.push(fmtCusto(g!.custo));
  const p = pctContexto(g);
  if (p != null) partes.push(`contexto ${p}%`);
  if (velocidade) partes.push(velocidade);
  return partes.join(" · ");
}

/* ---------------- registro diário (tela Uso) ---------------- */

/** Chave: "AAAA-MM-DD|agente|projeto" → { t: tokens, c: custo, s: sessões que gastaram }. */
export type Registro = Record<string, { t: number; c: number; s: string[] }>;

export const diaDe = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Soma a diferença entre o gasto antigo e o novo de uma sessão no dia. */
export function registrar(reg: Registro, antes: Gasto | undefined, depois: Gasto, info: { agente: string; projeto: string; sessao: string; agora: number }): Registro {
  const dt = totalTokens(depois) - (antes ? totalTokens(antes) : 0);
  const dc = (depois.custo ?? 0) - (antes?.custo ?? 0);
  if (dt <= 0 && dc <= 0) return reg;
  const k = `${diaDe(info.agora)}|${info.agente}|${info.projeto}`;
  const e = reg[k] ?? { t: 0, c: 0, s: [] };
  return { ...reg, [k]: { t: e.t + Math.max(0, dt), c: e.c + Math.max(0, dc), s: e.s.includes(info.sessao) ? e.s : [...e.s, info.sessao] } };
}

export type Totais = { tokens: number; custo: number; temCusto: boolean };
export type Visao = { porAgente: Record<string, Totais>; porProjeto: Record<string, Totais>; porDia: { dia: string; tokens: number; custo: number }[]; total: Totais };

/** Totais dos últimos `dias` dias (contando hoje). */
export function visao(reg: Registro, dias: number, agora = Date.now()): Visao {
  const desde = diaDe(agora - (dias - 1) * 86400000);
  const porAgente: Record<string, Totais> = {}, porProjeto: Record<string, Totais> = {}, dia: Record<string, { tokens: number; custo: number }> = {};
  const total: Totais = { tokens: 0, custo: 0, temCusto: false };
  const soma = (m: Record<string, Totais>, k: string, t: number, c: number) => {
    const e = (m[k] ??= { tokens: 0, custo: 0, temCusto: false });
    e.tokens += t; e.custo += c; e.temCusto ||= c > 0;
  };
  for (const [k, v] of Object.entries(reg)) {
    const [d, agente, projeto] = k.split("|");
    if (d < desde) continue;
    soma(porAgente, agente, v.t, v.c);
    soma(porProjeto, raizDoProjeto(projeto), v.t, v.c);
    const e = (dia[d] ??= { tokens: 0, custo: 0 });
    e.tokens += v.t; e.custo += v.c;
    total.tokens += v.t; total.custo += v.c; total.temCusto ||= v.c > 0;
  }
  const porDia = Array.from({ length: dias }, (_, i) => diaDe(agora - (dias - 1 - i) * 86400000)).map((d) => ({ dia: d, ...(dia[d] ?? { tokens: 0, custo: 0 }) }));
  return { porAgente, porProjeto, porDia, total };
}

/** Tira do registro o que for mais velho que `dias` (para não crescer para sempre). */
export function podar(reg: Registro, dias = 90, agora = Date.now()): Registro {
  const desde = diaDe(agora - dias * 86400000);
  return Object.fromEntries(Object.entries(reg).filter(([k]) => k.split("|")[0] >= desde));
}
