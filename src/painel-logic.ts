// O que cada sessão está fazendo agora, para o painel flutuante (specs/013, História 7).
import type { Item, Session } from "./types";

export interface LinhaPainel {
  id: string;
  titulo: string;
  motor: Session["engine"];
  cor?: string;
  esperando: boolean;
  fazendo: string;
}

const curto = (t: string, n = 60) => {
  const l = t.replace(/\s+/g, " ").trim();
  return l.length > n ? l.slice(0, n - 1) + "…" : l;
};
const arquivo = (p: unknown) => String(p ?? "").split(/[\\/]/).pop() || "um arquivo";

export function atividade(s: Pick<Session, "items" | "status" | "streaming">): string {
  if (s.status === "waiting") {
    const p = [...s.items].reverse().find((i) => i.kind === "permission" && !i.resolved);
    if (p?.kind === "permission") return p.toolName === "AskUserQuestion" ? "esperando sua resposta" : `esperando permissão: ${p.toolName}`;
    return "esperando você";
  }
  if (s.streaming) return "escrevendo a resposta";
  let t: Extract<Item, { kind: "tool" }> | undefined;
  for (let i = s.items.length - 1; i >= 0 && s.items[i].kind !== "user"; i--) {
    const it = s.items[i];
    if (it.kind === "tool" && it.result === undefined) { t = it; break; }
  }
  if (!t) return "pensando";
  const a = t.input ?? {};
  if (a.command) return `rodando ${curto(String(a.command))}`;
  if (/^(edit|write|multiedit|notebookedit)/i.test(t.name)) return `editando ${arquivo(a.file_path ?? a.path)}`;
  if (/^read/i.test(t.name)) return `lendo ${arquivo(a.file_path ?? a.path)}`;
  if (/^(grep|glob|search)/i.test(t.name)) return "procurando no projeto";
  return curto(t.name);
}

/** Só as sessões trabalhando ou esperando; as que esperam você vêm primeiro. */
export function linhasDoPainel(sessoes: (Session & { cor?: string })[]): LinhaPainel[] {
  return sessoes
    .filter((s) => s.status !== "idle")
    .map((s) => ({ id: s.localId, titulo: s.title, motor: s.engine, cor: s.cor, esperando: s.status === "waiting", fazendo: atividade(s) }))
    .sort((a, b) => Number(b.esperando) - Number(a.esperando) || a.titulo.localeCompare(b.titulo));
}
