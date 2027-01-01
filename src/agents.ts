/**
 * Agentes: situação (instalado / logado) e MCP de cada um, no computador local ou numa
 * máquina remota (spec 002). Regras puras em agents-logic.ts; ver specs/003-agentes-por-igual.
 */
import { invoke } from "@tauri-apps/api/core";
import { getSettings, parseEnv } from "./settings";
import { maquina, remoteDe, testarMaquina, type RemoteOpts } from "./remote";
import { juntar, programaRemoto, separar } from "./remote-logic";
import {
  agyLoginAntigo, argsAdd, argsRemover, caminhoApiOpencode, chavesOpencode, comandosOpencode, lerSkills, mcpAgy, mcpClaude, mcpCodex, mcpOpencode,
  situacao, type Agente, type Comando, type NovoServidorMcp, type ServidorMcp, type Situacao, type Sondagem,
} from "./agents-logic";

type Out = { code: number | null; stdout: string; stderr: string };

/** "local" ou o id de uma máquina cadastrada. */
export type Onde = string;

const IS_WINDOWS = navigator.userAgent.includes("Windows");
export const ehWindows = (onde: Onde) => onde === "local" && IS_WINDOWS;

type Alvo = { remote: RemoteOpts | null; home: string; bins: Record<string, string> | null };

async function alvo(onde: Onde, homeLocal: string): Promise<Alvo> {
  if (onde === "local") return { remote: null, home: homeLocal, bins: null };
  const m = maquina(onde);
  if (!m) throw new Error("Máquina não encontrada nas Configurações.");
  return { remote: { target: m.target, path: m.path || undefined }, home: m.home || "/", bins: m.bins ?? {} };
}

/** Programa configurado para o agente (nome do binário de cada CLI). */
function programa(a: Agente): string {
  const cfg = getSettings().engines[a];
  if (a === "codex") return "codex"; // o CLI; o adaptador (codex-acp) é verificado à parte
  return cfg.program || a;
}

async function achar(nome: string, al: Alvo): Promise<string | null> {
  if (al.bins) return al.bins[nome.split(/[\\/]/).pop()!.replace(/\.(exe|cmd)$/i, "")] ?? null;
  return invoke<string | null>("which_program", { name: nome }).catch(() => null);
}

function rodar(al: Alvo, a: Agente | null, program: string, args: string[]): Promise<Out> {
  const env = a ? parseEnv(getSettings().engines[a].env, al.home) : null;
  return invoke<Out>("run_capture", { program, args, cwd: al.home, env, remote: al.remote })
    .catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
}

const STATUS: Record<Agente, string[]> = {
  claude: ["auth", "status"],
  codex: ["login", "status"],
  opencode: ["auth", "list"],
  agy: ["login", "--status"],
};

export type Verificado = Situacao & { sondagem: Sondagem };

/** Situação dos quatro agentes, em paralelo (FR-001). Na máquina remota, testa a máquina de novo antes. */
export async function verificarAgentes(onde: Onde, homeLocal: string): Promise<Record<Agente, Verificado>> {
  if (onde !== "local") {
    const m = maquina(onde);
    if (m) {
      const r = await testarMaquina(m);
      if (r.tipo !== "ok") throw new Error(r.mensagem);
    }
  }
  const al = await alvo(onde, homeLocal);
  const npm = !!(await achar("npm", al));
  const um = async (a: Agente): Promise<[Agente, Verificado]> => {
    const bin = await achar(programa(a), al);
    const s: Sondagem = { bin, npm };
    if (a === "codex") s.adaptador = await achar(getSettings().engines.codex.program || "codex-acp", al);
    if (bin) {
      s.status = await rodar(al, a, bin, STATUS[a]);
      if (a === "agy" && agyLoginAntigo(s.status.stderr)) s.loginAntigo = true;
    }
    return [a, { ...situacao(a, s), sondagem: s }];
  };
  const lista = await Promise.all((["claude", "codex", "opencode", "agy"] as Agente[]).map(um));
  return Object.fromEntries(lista) as Record<Agente, Verificado>;
}

/** Pasta onde abrir o terminal de instalação/login: a pasta pessoal do lugar escolhido. */
export async function pastaDoTerminal(onde: Onde, homeLocal: string): Promise<string> {
  if (onde === "local") return homeLocal;
  const m = maquina(onde);
  return juntar(onde, m?.home || "/");
}

/* ---------------- MCP ---------------- */

const LISTAR: Record<Agente, string[]> = {
  claude: ["mcp", "list"],
  codex: ["mcp", "list", "--json"],
  opencode: ["mcp", "list"],
  agy: ["mcp", "list"],
};
const LER: Record<Agente, (t: string) => ServidorMcp[]> = { claude: mcpClaude, codex: mcpCodex, opencode: mcpOpencode, agy: mcpAgy };

async function binOuErro(a: Agente, al: Alvo): Promise<string> {
  const bin = await achar(programa(a), al);
  if (!bin) throw new Error("Este agente não está instalado aqui. Instale pela tela Agentes prontos?.");
  return bin;
}

export async function listarMcp(a: Agente, onde: Onde, homeLocal: string): Promise<ServidorMcp[]> {
  const al = await alvo(onde, homeLocal);
  const r = await rodar(al, a, await binOuErro(a, al), LISTAR[a]);
  const lista = LER[a](r.stdout);
  if (!lista.length && r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split("\n").slice(-2).join(" ") || "Não consegui listar.");
  return lista;
}

const erroDe = (r: Out) => (r.stderr || r.stdout).trim().split("\n").filter(Boolean).slice(-3).join(" ") || "Falhou.";

export async function adicionarMcp(a: Agente, onde: Onde, homeLocal: string, n: NovoServidorMcp, escopoClaude?: string): Promise<void> {
  const al = await alvo(onde, homeLocal);
  const r = await rodar(al, a, await binOuErro(a, al), argsAdd(a, n, escopoClaude));
  if (r.code !== 0) throw new Error(erroDe(r));
}

export async function removerMcp(a: Agente, onde: Onde, homeLocal: string, nome: string): Promise<void> {
  const al = await alvo(onde, homeLocal);
  const args = argsRemover(a, nome);
  if (args) {
    const r = await rodar(al, a, await binOuErro(a, al), args);
    if (r.code !== 0) throw new Error(erroDe(r));
    return;
  }
  // OpenCode: sem `mcp remove`; tira a chave do arquivo que o `mcp list` lê (research §3).
  const base = `${al.home.replace(/\/$/, "")}/.config/opencode/opencode`;
  let removidas = 0;
  const erros: string[] = [];
  for (const arq of [`${base}.json`, `${base}.jsonc`]) {
    try {
      removidas += await invoke<number>("json_remove_keys", { path: arq, keys: chavesOpencode(nome), remote: al.remote });
    } catch (e) {
      if (!/não consegui ler/.test(String(e))) erros.push(String(e));
    }
  }
  if (erros.length) throw new Error(erros.join(" "));
  if (!removidas) throw new Error(`Não achei "${nome}" em ${base}.json(c). Se ele vem da configuração do projeto, remova lá.`);
}

/* ---------------- comandos "/" do Antigravity ---------------- */

/** Script POSIX: imprime o início de cada SKILL.md, do projeto (subindo até a raiz do git) às globais (research §4). */
const SKILLS = `
d="$1"
mostra() { for f in "$1"/*/SKILL.md; do [ -f "$f" ] && { echo "@@KODA_SKILL $f"; sed -n '1,15p' "$f"; }; done; }
while [ -n "$d" ]; do
  for n in .agents .agent _agents _agent; do [ -d "$d/$n/skills" ] && mostra "$d/$n/skills"; done
  [ -e "$d/.git" ] && break
  p=$(dirname "$d"); [ "$p" = "$d" ] && break; d="$p"
done
mostra "$HOME/.gemini/config/skills"
mostra "$HOME/.gemini/antigravity-cli/builtin/skills"
exit 0
`;

export async function skillsAgy(pasta: string): Promise<Comando[]> {
  const { remote } = remoteDe(pasta);
  if (!remote && IS_WINDOWS) return []; // sem sh no Windows: fica só o cache
  const r = await invoke<Out>("run_capture", {
    program: "sh", args: ["-c", SKILLS, "sh", separar(pasta).path], cwd: null, env: null, remote,
  });
  return lerSkills(r.stdout);
}

/* ---------------- comandos "/" do OpenCode ---------------- */

/**
 * Pergunta a lista ao OpenCode sem abrir sessão nem usar modelo. Numa pasta que ele ainda não abriu,
 * a primeira resposta vem incompleta: repete até duas respostas iguais (no máximo 5).
 */
export async function comandosDoOpencode(pasta: string): Promise<Comando[]> {
  const { path, remote, maquina: m } = remoteDe(pasta);
  const cfg = getSettings().engines.opencode;
  const program = m ? programaRemoto(cfg.program || "opencode", m.bins ?? {}).programa : cfg.program || "opencode";
  const env = parseEnv(cfg.env, m ? m.home || "~" : await invoke<string>("home_dir"));
  const pedir = (oque: "command" | "skill") =>
    invoke<Out>("run_capture", { program, args: ["api", "get", caminhoApiOpencode(oque, path)], cwd: null, env, remote }).then((r) => r.stdout);
  let antes = "", lista: Comando[] = [];
  for (let i = 0; i < 5; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 1000));
    const nova = comandosOpencode(await pedir("command"), await pedir("skill"));
    if (!nova) break; // versão sem essa API, ou pasta que não existe
    lista = nova;
    const agora = nova.map((c) => c.name).join("\n");
    if (agora === antes) break;
    antes = agora;
  }
  return lista;
}
