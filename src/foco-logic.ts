// Digitar sem clicar na caixa de mensagem (specs/013). Puro e testado.
import type { Tecla } from "./atalho-logic";

export type Contexto = {
  /** O foco está num campo ou no terminal: a tecla é dele. */
  campo: boolean;
  /** Há um pedido ou pergunta aberto na conversa: 1–9 respondem (specs/019). */
  cartao: boolean;
};

/** A tecla escreve algo e deve ir para a caixa de mensagem? Espaço, Enter e setas seguem com a página. */
export function vaiParaACaixa(e: Tecla & { altGr?: boolean }, c: Contexto): boolean {
  if (c.campo) return false;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "v") return true;
  // AltGr chega como Ctrl+Alt no Windows.
  if (!e.altGr && (e.ctrlKey || e.metaKey || e.altKey)) return false;
  if (e.key === "Dead") return true;
  if ([...e.key].length !== 1 || e.key === " ") return false;
  return !(c.cartao && /^[1-9]$/.test(e.key));
}
