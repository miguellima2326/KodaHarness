/** Trecho no alto da conversa e quanto dele já tinha passado (0 a 1). */
export type Ancora = { el: Element; parte: number };

/** Muda quando o texto quebra em outro lugar ou a conversa fica mais alta ou mais baixa. */
export const medida = (rolo: HTMLElement) =>
  `${rolo.clientWidth}x${rolo.clientHeight}x${getComputedStyle(rolo.firstElementChild!).paddingLeft}`;

/** Lembra o que a pessoa está lendo; null quando algo cobre a conversa. */
export function ancorar(rolo: HTMLElement): Ancora | null {
  const r = rolo.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + 28);
  if (!el || el === rolo || !rolo.contains(el) || el.matches(".messages-inner")) return null;
  const b = el.getBoundingClientRect();
  return b.height ? { el, parte: (r.top - b.top) / b.height } : null;
}

/** Depois de mudar o tamanho: fim da conversa continua no fim; senão, o mesmo trecho continua no alto. */
export function manterRolagem(rolo: HTMLElement, noFim: boolean, a: Ancora | null) {
  if (noFim) rolo.scrollTop = rolo.scrollHeight;
  else if (a?.el.isConnected) {
    const b = a.el.getBoundingClientRect();
    rolo.scrollTop += b.top + a.parte * b.height - rolo.getBoundingClientRect().top;
  }
}
