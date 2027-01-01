/**
 * Fila de mensagens (specs/028). Com o Claude trabalhando, a mensagem vai logo para o agente, que a lê na
 * próxima pausa (entre uma ferramenta e outra). Os outros agentes só recebem a próxima quando param.
 * Puro (testado direto no Node).
 */
import type { NaFila, Session } from "./types";

type Estado = Pick<Session, "status" | "live" | "items" | "updatedMs"> & Partial<Pick<Session, "fila" | "filaAoVivo" | "reiniciar" | "entreTurnos" | "ritmo" | "sugestao" | "recap" | "turnStartMs">>;

export const temEntregue = (s: Pick<Session, "fila">) => !!s.fila?.some((m) => m.entregue);

/**
 * A próxima que já pode ir para o agente ocupado. Comando "/" espera o fim do turno, e as que
 * vêm depois dele também, para manter a ordem.
 */
export function proximaParaEntregar(s: Estado): NaFila | undefined {
  if (!s.live || !s.filaAoVivo || s.reiniciar || s.status === "idle") return undefined;
  const m = s.fila?.find((x) => !x.entregue);
  return m && !m.enviado.trimStart().startsWith("/") ? m : undefined;
}

/** O agente leu a mensagem: ela sai da fila e entra na conversa. */
export function entrou<S extends Estado>(s: S, id: string, agora: number): S {
  const m = s.fila?.find((x) => x.id === id);
  if (!m) return s;
  return {
    ...s,
    // Entre turnos ela abre um turno novo; no meio, o turno continua.
    ...(s.entreTurnos ? { entreTurnos: undefined, turnStartMs: agora, ritmo: undefined } : {}),
    status: s.status === "waiting" ? "waiting" : "running",
    updatedMs: agora, sugestao: undefined, recap: undefined,
    fila: s.fila!.filter((x) => x.id !== id),
    items: [...s.items, { kind: "user", text: m.mostrado, resumo: m.resumo, anexos: m.anexos.length ? m.anexos : undefined }],
  };
}

export const tirar = <S extends Pick<Session, "fila">>(s: S, id: string): S => ({ ...s, fila: s.fila?.filter((m) => m.id !== id) });

/** O processo do agente acabou: o que ele não leu volta a esperar no Koda. */
export const devolver = (fila: NaFila[] | undefined, novoId: () => string): NaFila[] | undefined =>
  fila?.map((m) => (m.entregue ? { ...m, id: novoId(), entregue: undefined } : m));

/** "Enviar agora": a mensagem passa à frente das que esperam no Koda. */
export function adiantar(fila: NaFila[] | undefined, id: string): NaFila[] | undefined {
  const m = fila?.find((x) => x.id === id);
  if (!fila || !m || m.entregue) return fila;
  const resto = fila.filter((x) => x.id !== id);
  return [...resto.filter((x) => x.entregue), { ...m, agora: true }, ...resto.filter((x) => !x.entregue)];
}

/** A última da fila, se dá para trazer de volta à caixa com ↑ (só texto digitado). */
export function editavel(fila: NaFila[] | undefined): NaFila | undefined {
  const m = fila?.[fila.length - 1];
  return m && !m.resumo && !m.imagens.length && !m.anexos.length && m.mostrado === m.enviado ? m : undefined;
}

/** Interrompido: pedidos de permissão abertos não valem mais. */
export const fecharPedidos = (items: Session["items"]): Session["items"] =>
  items.some((i) => i.kind === "permission" && !i.resolved)
    ? items.map((i) => (i.kind === "permission" && !i.resolved ? { ...i, resolved: "deny" as const } : i))
    : items;
