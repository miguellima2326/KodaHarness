import { structuredPatch } from "diff";
import type { EngineId, FilePatch, Item, Option, Session, SlashCommand } from "../types";
import type { EngineSettings } from "../settings";
import type { EventoBruto } from "../notify-logic";
import type { Uso } from "../usage-logic";

/** Rodando no Windows? (para mostrar comandos de instalação certos) */
export const IS_WINDOWS = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

export interface Effects {
  /** Evento para avisar a pessoa (o App monta o texto; specs/004). */
  notify?: EventoBruto;
  /** Limites informados pelo agente (specs/005). */
  usage?: Uso;
  turnEnded?: boolean;
}

export interface Ctx {
  write: (msg: unknown) => Promise<void>;
  /** Atualiza a sessão fora do fluxo de uma linha (ex.: depois de uma resposta assíncrona). */
  patch: (fn: (s: Session) => Session) => void;
}

export interface Adapter {
  id: EngineId;
  label: string;
  badge: string; // letra do selo
  color: string;
  blurb: string;
  defaultProgram: string;
  installHint: string;
  /** O motor tem histórico próprio lido pelo app (Claude) ou guardamos nós. */
  persist: boolean;
  /** Trocar modelo/modo exige reiniciar o processo. */
  restartOnOptionChange: boolean;
  /** Mesmo assim, o modo de permissão troca com o processo rodando (por `setOption`). */
  modoAoVivo?: boolean;
  models: Option[];
  modes: Option[];
  command(s: Session, cfg: EngineSettings): { program: string; args: string[] };
  onStarted?(s: Session, ctx: Ctx): void;
  /** O motor recebe imagem junto da mensagem; senão vai o caminho do arquivo. */
  imagens?: boolean;
  /** `id` identifica a mensagem para o agente, se ele souber avisar quando a leu. */
  send(s: Session, text: string, ctx: Ctx, imagens?: { mime: string; dados: string }[], id?: string): void;
  /** Retira uma mensagem já entregue que ele ainda não leu (specs/028). */
  cancelarMensagem?(s: Session, id: string, ctx: Ctx): void;
  answer(s: Session, item: Extract<Item, { kind: "permission" }>, choice: "allow" | "always" | "deny", ctx: Ctx): void;
  /** Pede um resumo de onde a conversa parou, sem criar mensagem (specs/026). */
  pedirRecap?(s: Session, ctx: Ctx): Promise<void>;
  /** Devolve "kill" se o motor não sabe interromper e o processo deve ser encerrado. */
  interrupt(s: Session, ctx: Ctx): "kill" | void;
  setOption?(s: Session, key: "model" | "permissionMode", value: string, ctx: Ctx): void;
  onLine(s: Session, msg: any, fx: Effects, ctx: Ctx): Session;
  onExit?(s: Session): void;
  /** Comandos "/" antes de o agente subir (ele só sobe na primeira mensagem). */
  listarComandos?(s: Session): Promise<SlashCommand[]>;
}

/* ---------- utilidades comuns aos adaptadores ---------- */

/** Move texto e raciocínio em andamento para itens definitivos. */
export function flush(s: Session): Session {
  if (!s.streaming && !s.thinkBuf) return s;
  const items = [...s.items];
  if (s.thinkBuf.trim()) items.push({ kind: "thinking", text: s.thinkBuf });
  if (s.streaming.trim()) items.push({ kind: "text", text: s.streaming });
  return { ...s, items, streaming: "", thinkBuf: "" };
}

export function endTurn(s: Session, fx: Effects, error?: string): Session {
  const f = flush(s);
  // Última resposta de texto deste turno (depois da última mensagem da pessoa).
  let ultimo: { text?: string } | undefined;
  for (let i = f.items.length - 1; i >= 0 && f.items[i].kind !== "user"; i--)
    if (f.items[i].kind === "text") { ultimo = f.items[i] as { text: string }; break; }
  fx.notify = error ? { kind: "error", text: error } : { kind: "done", text: ultimo?.text ?? "" };
  fx.turnEnded = true;
  return {
    ...f,
    status: "idle",
    updatedMs: Date.now(),
    items: error ? [...f.items, { kind: "notice", tone: "error", text: error }] : f.items,
  };
}

export function textOf(content: any): string {
  if (content == null) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map(textOf).filter(Boolean).join("\n");
  if (content.type === "text") return content.text ?? "";
  if (content.type === "content") return textOf(content.content);
  if (content.type === "diff") return `editou ${content.path ?? ""}`;
  if (content.type === "image") return "[imagem]";
  return "";
}

/** Calcula um patch quando o motor só informa o texto antes/depois. */
export function makePatch(path: string, oldText: string | null, newText: string): FilePatch {
  const p = structuredPatch(path, path, oldText ?? "", newText, "", "", { context: 3 });
  return {
    path,
    kind: oldText == null || oldText === "" ? "create" : "update",
    hunks: p.hunks.map((h) => ({ ...h, lines: h.lines.filter((l) => !l.startsWith("\\")) })),
  };
}
