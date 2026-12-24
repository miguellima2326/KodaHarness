// Atalhos dos cartões de pedido e pergunta (specs/019). Puro e testado.

/** Tempo mínimo na tela antes de aceitar tecla: quem estava digitando não responde sem ver. */
export const ESPERA_MS = 600;

export type Tecla = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; repeat?: boolean };
/** Onde a tecla foi dada: fora de campos, na caixa de mensagem vazia, ou num campo em uso. */
export type Onde = "livre" | "caixa-vazia" | "digitando";

export function teclaDoCartao(e: Tecla, onde: Onde, idade: number): number | "enter" | null {
  if (onde === "digitando" || idade < ESPERA_MS || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null;
  if (e.key === "Enter") return "enter";
  return /^[1-9]$/.test(e.key) ? Number(e.key) : null;
}

export type Escolha = "allow" | "always" | "deny";
export const opcoesDoPedido = (podeSempre: boolean): Escolha[] => (podeSempre ? ["allow", "always", "deny"] : ["allow", "deny"]);
