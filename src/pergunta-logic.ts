/**
 * Perguntas com opções (specs/012): a ferramenta AskUserQuestion do Claude. A resposta vai como
 * permissão concedida com `answers` { pergunta → resposta }, várias opções separadas por ", "
 * (formato verificado ao vivo). Puro (testado direto no Node).
 */

export type Opcao = { label: string; description?: string };
export type Pergunta = { question: string; header?: string; options: Opcao[]; multiSelect: boolean };
/** Escolha de uma pergunta: opções marcadas e/ou texto livre ("Outra resposta"). */
export type Escolha = { sel: string[]; outro?: string };

export const ehPerguntaComOpcoes = (tool?: string) => tool === "AskUserQuestion";

export function lerPerguntas(input: any): Pergunta[] {
  const qs = Array.isArray(input?.questions) ? input.questions : [];
  return qs
    .filter((q: any) => typeof q?.question === "string")
    .map((q: any) => ({
      question: q.question,
      header: typeof q.header === "string" ? q.header : undefined,
      multiSelect: !!q.multiSelect,
      options: (Array.isArray(q.options) ? q.options : [])
        .filter((o: any) => typeof o?.label === "string")
        .map((o: any) => ({ label: o.label, description: typeof o.description === "string" ? o.description : undefined })),
    }));
}

/** Resposta de uma pergunta em texto (vazio = sem resposta). */
export function respostaDe(e: Escolha | undefined): string {
  if (!e) return "";
  return [...e.sel, ...(e.outro?.trim() ? [e.outro.trim()] : [])].join(", ");
}

export const faltam = (ps: Pergunta[], es: Record<number, Escolha>) => ps.filter((_, i) => !respostaDe(es[i])).length;

/** `answers` para o agente. */
export function montarRespostas(ps: Pergunta[], es: Record<number, Escolha>): Record<string, string> {
  const out: Record<string, string> = {};
  ps.forEach((p, i) => { const r = respostaDe(es[i]); if (r) out[p.question] = r; });
  return out;
}

/** Clicar numa opção: única troca; múltipla liga/desliga (e opção única limpa o texto livre). */
export function escolher(p: Pergunta, e: Escolha | undefined, label: string): Escolha {
  const atual = e ?? { sel: [] };
  if (!p.multiSelect) return { sel: [label] };
  return { ...atual, sel: atual.sel.includes(label) ? atual.sel.filter((x) => x !== label) : [...atual.sel, label] };
}

/** Texto livre: na opção única ele substitui a escolha. */
export function comOutro(p: Pergunta, e: Escolha | undefined, texto: string): Escolha {
  return p.multiSelect ? { sel: e?.sel ?? [], outro: texto } : { sel: [], outro: texto };
}

/** Uma pergunta só, de opção única: o clique já responde. */
export const respondeNoClique = (ps: Pergunta[]) => ps.length === 1 && !ps[0].multiSelect;
