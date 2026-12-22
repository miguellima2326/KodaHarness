/**
 * Aprovar ou negar pelo aviso (specs/010): o que é arriscado demais para permitir sem abrir o
 * Koda, e a fila de pedidos esperando. Puro (testado direto no Node).
 */

/** Texto do comando, venha como string (Claude, OpenCode) ou lista (Codex). */
export function comandoDe(input: any): string {
  const c = input?.command ?? input?.cmd;
  if (Array.isArray(c)) {
    // ["bash", "-lc", "rm -rf x"] → o script; senão junta.
    const i = c.findIndex((x) => x === "-c" || x === "-lc");
    return String(i >= 0 && c[i + 1] != null ? c[i + 1] : c.join(" "));
  }
  return typeof c === "string" ? c : "";
}

/** Início de um comando: começo, depois de ; & | ( $( , ou passado a xargs/sudo/env/time. */
const CMD = String.raw`(?:^|[;&|(]|\bxargs\s+|\bsudo\s+|\bexec\s+|\btime\s+)\s*`;
const r = (corpo: string) => new RegExp(CMD + corpo);

const REGRAS: [RegExp, string][] = [
  [r(String.raw`sudo\s`), "usa sudo"],
  [r(String.raw`rm\s+(-[a-zA-Z]+\s+)*(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\b`), "apaga pastas inteiras"],
  [r(String.raw`git\s+push\b[^;&|]*(\s--force\b|\s--force-with-lease\b|\s-[a-zA-Z]*f[a-zA-Z]*\b|\s\+\S)`), "força o push"],
  [r(String.raw`git\s+reset\b[^;&|]*\s--hard\b`), "descarta alterações (reset --hard)"],
  [r(String.raw`git\s+clean\b[^;&|]*\s-[a-zA-Z]*f`), "apaga arquivos fora do git (clean -f)"],
  [r(String.raw`git\s+checkout\s+(--\s+)?\.(\s|$)`), "descarta alterações (checkout .)"],
  [r(String.raw`git\s+branch\s+-D\b`), "apaga branch"],
  [r(String.raw`(mkfs(\.\w+)?|dd)\s`), "mexe direto no disco"],
  [r(String.raw`(chmod|chown)\s+-R\b`), "muda permissões em massa"],
  [/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b/, "roda script baixado da internet"],
  [/>\s*\/dev\/(sd|nvme|disk)/, "escreve direto no disco"],
];

/** Por que o pedido é arriscado, ou null (FR-004). `pasta` = pasta do projeto (sem ssh://). */
export function riscoDoPedido(tool: string | undefined, input: any, pasta?: string): string | null {
  const cmd = comandoDe(input);
  if (cmd) {
    for (const [re, motivo] of REGRAS) if (re.test(cmd)) return motivo;
  }
  const arq = input?.file_path ?? input?.notebook_path ?? input?.path;
  const escreve = /^(Edit|MultiEdit|Write|NotebookEdit)$/.test(tool ?? "") || /^(edit|write|delete)$/i.test(input?.kind ?? "");
  if (escreve && typeof arq === "string" && pasta && arq.startsWith("/")) {
    const base = pasta.replace(/\/+$/, "") + "/";
    if (!(arq + "/").startsWith(base) && !arq.startsWith(base)) return "mexe fora da pasta do projeto";
  }
  return null;
}

export type PedidoPendente = {
  localId: string;
  requestId: string;
  sessao: string;
  engine: string;
  tool: string;
  input: any;
  canAlways: boolean;
  risco: string | null;
  em: number;
};

type SessaoMin = {
  localId: string; title: string; engine: string; cwd: string; updatedMs: number;
  items: { kind: string; requestId?: string; toolName?: string; input?: any; canAlways?: boolean; resolved?: string }[];
};

/** Pedidos sem resposta de todas as sessões, mais antigos primeiro (FR-007). */
export function pendentes(sessoes: SessaoMin[], pastaLocal: (cwd: string) => string = (c) => c): PedidoPendente[] {
  const out: PedidoPendente[] = [];
  for (const s of sessoes) {
    for (const i of s.items) {
      if (i.kind !== "permission" || i.resolved || !i.requestId) continue;
      if (/^AskUserQuestion$/.test(i.toolName ?? "")) continue; // pergunta: responde-se na conversa
      out.push({
        localId: s.localId, requestId: i.requestId, sessao: s.title, engine: s.engine,
        tool: i.toolName ?? "", input: i.input, canAlways: !!i.canAlways,
        risco: riscoDoPedido(i.toolName, i.input, pastaLocal(s.cwd)), em: s.updatedMs,
      });
    }
  }
  return out.sort((a, b) => a.em - b.em);
}

/** Botões do aviso: arriscado não tem Permitir; "Sempre" nunca sai no aviso. */
export function botoesDoAviso(risco: string | null): [string, string][] {
  return risco ? [["deny", "Negar"], ["open", "Abrir"]] : [["allow", "Permitir"], ["deny", "Negar"], ["open", "Abrir"]];
}

/** Chave que vai e volta no aviso: identifica o pedido. */
export const chaveDoPedido = (localId: string, requestId: string) => JSON.stringify([localId, requestId]);
export function lerChave(ch: string): { localId: string; requestId: string } | null {
  try {
    const [localId, requestId] = JSON.parse(ch);
    return typeof localId === "string" && typeof requestId === "string" ? { localId, requestId } : null;
  } catch { return null; }
}
