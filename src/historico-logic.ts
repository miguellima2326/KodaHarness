// Mensagens anteriores com ↑/↓ (specs/016). Puro e testado.

export type Posicao = { i: number; rascunho: string };
export type Caixa = { texto: string; inicio: number; fim: number };

/** O que a seta faz: texto novo e posição, ou null para o cursor andar normalmente. */
export function navegar(hist: string[], pos: Posicao | null, caixa: Caixa, seta: "cima" | "baixo"): { texto: string; pos: Posicao | null } | null {
  const { texto, inicio, fim } = caixa;
  // Editou a mensagem trazida: deixou de navegar.
  const atual = pos && hist[pos.i] === texto ? pos : null;
  if (inicio !== fim) return null;
  if (seta === "cima") {
    if (atual ? texto.slice(0, inicio).includes("\n") : inicio !== 0) return null;
    const i = (atual ? atual.i : hist.length) - 1;
    return i < 0 ? null : { texto: hist[i], pos: { i, rascunho: atual ? atual.rascunho : texto } };
  }
  if (!atual || texto.slice(fim).includes("\n")) return null;
  const i = atual.i + 1;
  return i < hist.length ? { texto: hist[i], pos: { ...atual, i } } : { texto: atual.rascunho, pos: null };
}

/** Mensagens da pessoa, da mais antiga à mais nova, sem repetir em sequência. */
export function historico(items: { kind: string; text?: string; resumo?: string }[], fila: { mostrado: string; resumo?: string }[] = []): string[] {
  const textos = [
    ...items.filter((i) => i.kind === "user" && !i.resumo).map((i) => i.text ?? ""),
    ...fila.filter((m) => !m.resumo).map((m) => m.mostrado),
  ];
  return textos.filter((t, i) => t.trim() && t !== textos[i - 1]);
}
