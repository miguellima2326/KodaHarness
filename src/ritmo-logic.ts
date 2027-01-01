/**
 * Tokens por segundo (specs/027). Conta só o tempo em que o modelo está escrevendo:
 * ferramenta rodando, pedido de permissão e espera pelo primeiro pedaço ficam de fora.
 * Puro (testado direto no Node).
 */

export type Ritmo = {
  /** Início do trecho que está sendo escrito; ausente = parado. */
  desde?: number;
  /** Último pedaço que chegou. */
  ultimo: number;
  /** Tempo escrevendo nos trechos já fechados, em ms. */
  ativo: number;
  /** Tokens informados pelo agente nos trechos já fechados. */
  tokens: number;
  /** Letras que chegaram e o agente ainda não contou em tokens. */
  letras: number;
};

const LETRAS_POR_TOKEN = 4;
const novo = (agora: number): Ritmo => ({ ultimo: agora, ativo: 0, tokens: 0, letras: 0 });

/** Chegou um pedaço do modelo. */
export function escreveu(r0: Ritmo | undefined, letras: number, agora: number): Ritmo {
  const r = r0 ?? novo(agora);
  return { ...r, desde: r.desde ?? agora, ultimo: agora, letras: r.letras + letras };
}

/** O trecho terminou em `ate`. Com `tokens`, a contagem do agente substitui a estimativa. */
export function parou(r: Ritmo | undefined, ate: number, tokens?: number): Ritmo | undefined {
  if (!r) return r;
  return {
    ...r, desde: undefined,
    ativo: r.ativo + (r.desde === undefined ? 0 : Math.max(0, ate - r.desde)),
    ...(tokens === undefined ? {} : { tokens: r.tokens + tokens, letras: 0 }),
  };
}

/** Estimativa de agora, pelo tamanho do texto que já chegou. */
export function velocidadeAoVivo(r?: Ritmo): number | undefined {
  if (!r) return undefined;
  const ms = r.ativo + (r.desde === undefined ? 0 : r.ultimo - r.desde);
  const tokens = r.tokens + r.letras / LETRAS_POR_TOKEN;
  return ms >= 1000 && tokens >= 1 ? tokens / (ms / 1000) : undefined;
}

/** Velocidade do turno com os tokens informados pelo agente. Turno curto demais não dá medida. */
export function velocidadeDoTurno(r: Ritmo | undefined, tokens: unknown): number | undefined {
  const ms = parou(r, r?.ultimo ?? 0)?.ativo ?? 0;
  return typeof tokens === "number" && tokens >= 10 && ms >= 500 ? tokens / (ms / 1000) : undefined;
}

/** Claude: cada mensagem abre em `message_start` e fecha em `message_delta`, com os tokens dela. */
export function ritmoClaude(r: Ritmo | undefined, msg: any, agora: number): Ritmo | undefined {
  if (msg.parent_tool_use_id) return r; // subagente
  // Raciocínio: o texto não vem, só a estimativa de tokens.
  if (msg.type === "system") {
    const t = msg.subtype === "thinking_tokens" ? msg.estimated_tokens_delta : undefined;
    return typeof t === "number" ? escreveu(r, t * LETRAS_POR_TOKEN, agora) : r;
  }
  const ev = msg.event;
  if (ev?.type === "message_start") return escreveu(r, 0, agora);
  if (ev?.type === "content_block_delta") return escreveu(r, (ev.delta?.text ?? ev.delta?.partial_json ?? "").length, agora);
  if (ev?.type === "message_delta" && typeof ev.usage?.output_tokens === "number") return parou(r, agora, ev.usage.output_tokens);
  return r;
}

/** Claude: só os trechos que fecharam com contagem (um turno interrompido deixa o último aberto). */
export const velocidadeClaude = (r?: Ritmo) => (r ? velocidadeDoTurno({ ...r, desde: undefined }, r.tokens) : undefined);

/** ACP: texto, raciocínio e a montagem da chamada contam; a ferramenta rodando, não. */
export function ritmoAcp(r: Ritmo | undefined, u: any, agora: number): Ritmo | undefined {
  switch (u?.sessionUpdate) {
    case "agent_message_chunk":
    case "agent_thought_chunk":
      return escreveu(r, typeof u.content?.text === "string" ? u.content.text.length : 0, agora);
    case "tool_call":
      return u.status === "in_progress" ? parou(escreveu(r, 0, agora), agora) : u.status === "completed" ? parou(r, r?.ultimo ?? 0) : escreveu(r, 0, agora);
    case "tool_call_update":
      if (u.status === "in_progress") return parou(r, agora);
      if (u.status === "completed" || u.status === "failed") return parou(r, r?.ultimo ?? 0);
  }
  return r;
}

/** "29 t/s"; com uma casa quando é lento. */
export const fmtVelocidade = (v: number) => `${v < 10 ? v.toFixed(1).replace(".", ",") : Math.round(v)} t/s`;
