// Sugestão da próxima mensagem (specs/015). Puro e testado.

type Estado = { status: string; sugestao?: string };

/** Sugestão a mostrar: só com o agente livre e a caixa sem nada. */
export function sugestaoVisivel(s: Estado, caixaVazia: boolean): string | undefined {
  return s.status === "idle" && caixaVazia ? s.sugestao : undefined;
}

/** Guarda o que o agente sugeriu; chegando atrasada (já há outro turno), é descartada. */
export function comSugestao<S extends Estado>(s: S, texto: unknown): S {
  const t = typeof texto === "string" ? texto.trim() : "";
  return t && s.status === "idle" ? { ...s, sugestao: t } : s;
}
