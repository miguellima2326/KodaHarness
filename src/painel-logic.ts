// O estado de cada sessão, para o ícone e a telinha flutuantes (specs/013, História 7).
import type { Item, Session } from "./types";
import { comandoDe, riscoDoPedido } from "./aprovar-logic.ts";
import { lerPerguntas } from "./pergunta-logic.ts";

export type Estado = "aprovar" | "responder" | "erro" | "trabalhando" | "terminou";
export const ROTULO: Record<Estado, string> = { aprovar: "Aprovar", responder: "Responder", erro: "Deu erro", trabalhando: "Trabalhando", terminou: "Terminou" };
const ORDEM: Estado[] = ["aprovar", "responder", "erro", "trabalhando", "terminou"];

export interface LinhaPainel {
  id: string;
  titulo: string;
  motor: Session["engine"];
  cor?: string;
  estado: Estado;
  fazendo: string;
  /** Pedido de permissão que pode ser respondido da telinha (arriscado só permite negar). */
  pedido?: { requestId: string; risco: string | null };
}

/** Precisa de uma ação da pessoa. */
export const precisaDeVoce = (l: LinhaPainel) => l.estado === "aprovar" || l.estado === "responder";

const semMarcas = (t: string) => t.replace(/[`*]+|^#+ /gm, "");
const curto = (t: string, n = 90) => {
  const l = t.replace(/\s+/g, " ").trim();
  return l.length > n ? l.slice(0, n - 1) + "…" : l;
};
const arquivo = (p: unknown) => String(p ?? "").split(/[\\/]/).pop() || "um arquivo";

export function atividade(s: Pick<Session, "items" | "streaming">): string {
  if (s.streaming) return "escrevendo a resposta";
  let t: Extract<Item, { kind: "tool" }> | undefined;
  for (let i = s.items.length - 1; i >= 0 && s.items[i].kind !== "user"; i--) {
    const it = s.items[i];
    if (it.kind === "tool" && it.result === undefined) { t = it; break; }
  }
  if (!t) return "pensando";
  const a = t.input ?? {};
  if (a.command) return `rodando ${curto(comandoDe(a), 60)}`;
  if (/^(edit|write|multiedit|notebookedit)/i.test(t.name)) return `editando ${arquivo(a.file_path ?? a.path)}`;
  if (/^read/i.test(t.name)) return `lendo ${arquivo(a.file_path ?? a.path)}`;
  if (/^(grep|glob|search)/i.test(t.name)) return "procurando no projeto";
  return curto(t.name, 60);
}

type ComCor = Session & { cor?: string };

function situacao(s: ComCor, pasta: (cwd: string) => string): Pick<LinhaPainel, "estado" | "fazendo" | "pedido"> | null {
  if (s.status === "waiting") {
    const p = [...s.items].reverse().find((i) => i.kind === "permission" && !i.resolved);
    if (p?.kind !== "permission") return { estado: "aprovar", fazendo: "esperando você" };
    if (p.toolName === "AskUserQuestion") return { estado: "responder", fazendo: curto(lerPerguntas(p.input)[0]?.question ?? "o agente fez uma pergunta") };
    const cmd = comandoDe(p.input);
    const alvo = p.input?.file_path ?? p.input?.path;
    return {
      estado: "aprovar",
      fazendo: cmd || (alvo ? `${p.toolName}: ${alvo}` : p.toolName),
      pedido: { requestId: p.requestId, risco: riscoDoPedido(p.toolName, p.input, pasta(s.cwd)) },
    };
  }
  if (s.status === "running") {
    const n = s.fila?.length ?? 0;
    return { estado: "trabalhando", fazendo: atividade(s) + (n ? ` · ${n} na fila` : "") };
  }
  if (s.prep && !s.prep.seguir && (s.prep.estado === "copiando" || s.prep.estado === "rodando"))
    return { estado: "trabalhando", fazendo: "preparando o worktree" };
  // Parou e a pessoa ainda não viu.
  if (s.unread) {
    const u = s.items[s.items.length - 1];
    if (u?.kind === "notice" && u.tone === "error") return { estado: "erro", fazendo: curto(u.text) };
    const texto = u?.kind === "text" ? curto(semMarcas(u.text)) : "";
    return { estado: "terminou", fazendo: texto || "resposta pronta" };
  }
  return null;
}

/** O que precisa de você primeiro, depois quem trabalha, depois o que terminou sem ser visto. */
export function linhasDoPainel(sessoes: ComCor[], pasta: (cwd: string) => string = (c) => c): LinhaPainel[] {
  return sessoes
    .flatMap((s) => {
      const x = situacao(s, pasta);
      return x ? [{ id: s.localId, titulo: s.title, motor: s.engine, cor: s.cor, ...x }] : [];
    })
    .sort((a, b) => ORDEM.indexOf(a.estado) - ORDEM.indexOf(b.estado) || a.titulo.localeCompare(b.titulo));
}
