/**
 * Avisos para quem volta a uma conversa (specs/026): o resumo de onde parou e
 * "tarefa nova? /clear economiza X tokens". Puro (testado direto no Node).
 */
import { fmtTokens, type Gasto } from "./gasto-logic.ts";

const MIN = 60_000;
/** Parada há pelo menos isto para valer um resumo. */
export const PARADA = 4 * MIN;
/** E a pessoa longe da conversa há pelo menos isto. */
export const LONGE = 3 * MIN;
/** Contexto a partir do qual vale sugerir recomeçar. */
export const CONTEXTO_GRANDE = 100_000;
/** Perto do limite do plano o resumo automático não é pedido. */
export const USO_ALTO = 90;
const FOLGA = 20_000;

type Estado = {
  engine: string;
  status: string;
  live: boolean;
  updatedMs: number;
  items: { kind: string }[];
  commands?: { name: string }[];
  fila?: unknown[];
  gasto?: Gasto;
  /** Quanto dura o cache do agente, em ms. */
  cacheMs?: number;
  recap?: string;
  recapPedido?: boolean;
  /** `updatedMs` do turno que já teve resumo pedido. */
  recapDe?: number;
};

/** Duração do cache informada no resultado do Claude; sem informação, fica a que já se sabia. */
export function duracaoDoCache(usage: any, antes?: number): number | undefined {
  const c = usage?.cache_creation;
  if (c?.ephemeral_1h_input_tokens > 0) return 60 * MIN;
  if (c?.ephemeral_5m_input_tokens > 0) return 5 * MIN;
  return antes;
}

/**
 * Pedir o resumo agora? Uma vez por turno, com a pessoa longe e o cache ainda quente:
 * depois que ele vence, o pedido releria a conversa inteira a preço cheio.
 */
export function devePedirRecap(s: Estado, longeDesde: number | undefined, pctUso: number, agora: number): boolean {
  if (s.engine !== "claude" || !s.live || s.status !== "idle" || s.recapPedido || s.fila?.length) return false;
  if (!s.commands?.some((c) => c.name === "recap")) return false;
  if (s.recapDe === s.updatedMs || pctUso >= USO_ALTO) return false;
  if (s.items.filter((i) => i.kind === "user").length < 2) return false;
  const parada = agora - s.updatedMs;
  if (parada < PARADA || parada > (s.cacheMs ?? 5 * MIN) - FOLGA) return false;
  return longeDesde !== undefined && agora - longeDesde >= LONGE;
}

/** O resultado é o do `/recap` pedido pelo Koda? Comando local não conta turno. */
export const ehResultadoDoRecap = (s: Pick<Estado, "recapPedido">, r: any) => !!s.recapPedido && r?.num_turns === 0;

/** Guarda o resumo. Falha não aparece; se a pessoa já mandou outra mensagem, ele não serve mais. */
export function comRecap<S extends Estado>(s: S, r: any): S {
  const t = typeof r?.result === "string" ? r.result.trim() : "";
  const serve = t && !r.is_error && s.status === "idle" && !/^(Couldn't generate|Recap cancelled|Unknown (slash )?command|API Error)/i.test(t);
  return { ...s, recapPedido: undefined, recap: serve ? t : undefined };
}

/** O custo do resumo conta, mas ele não é um turno da conversa. */
export function gastoDoRecap(antes: Gasto | undefined, depois: Gasto): Gasto {
  return { ...depois, turnos: antes?.turnos ?? 0, ultimo: antes?.ultimo, contexto: antes?.contexto, modelo: antes?.modelo };
}

/** Tokens que recomeçar economiza, quando vale avisar: conversa grande e a pessoa voltando a ela. */
export function economiaDeLimpar(s: Estado, agora: number): number | undefined {
  const usado = s.gasto?.contexto?.usado ?? 0;
  if (s.status !== "idle" || s.fila?.length || usado < CONTEXTO_GRANDE) return undefined;
  return s.recap || agora - s.updatedMs >= (s.cacheMs ?? 60 * MIN) ? usado : undefined;
}

export const textoEconomia = (tokens: number) => `${fmtTokens(tokens)} tokens`;
