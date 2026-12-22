/**
 * Preparação do worktree (specs/006): carregar/salvar a configuração do projeto, copiar
 * arquivos locais, rodar a preparação no terminal da sessão e o comando de rodar com porta própria.
 * Regras puras em worktree-logic.ts.
 */
import { invoke } from "@tauri-apps/api/core";
import { getSettings, updateSettings } from "./settings";
import { remoteDe } from "./remote";
import { separar } from "./remote-logic";
import { git } from "./git";
import { observar, rodarNoTerminal } from "./components/Terminal";
import {
  ARQUIVO_REPO, SINAIS, comMarcador, comandoComPorta, escolher, hostDoAlvo, lerArquivoRepo, lerMarcador,
  paraArquivoRepo, portaPara, sugerir, urlsLocais, urlParaAbrir, type Origem, type Preparacao,
} from "./worktree-logic";

const IS_WINDOWS = navigator.userAgent.includes("Windows");
/** O terminal local do Windows é o PowerShell; o remoto é sempre um shell POSIX. */
const powershell = (pasta: string) => IS_WINDOWS && !remoteDe(pasta).remote;
const juntar = (raiz: string, rel: string) => `${raiz.replace(/[\\/]+$/, "")}/${rel}`;

/** Raiz do repositório principal (mesmo a partir de um worktree). */
export async function raizDoRepo(cwd: string): Promise<string | null> {
  const r = await git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).catch(() => null);
  if (!r || r.code !== 0) return null;
  const common = r.stdout.trim().replace(/\\/g, "/").replace(/\/\.git\/?$/, "");
  const { remote } = remoteDe(cwd);
  if (!remote) return common;
  return cwd.replace(/^(ssh:\/\/[^/]+).*/, "$1") + common;
}

async function lerTexto(pasta: string, rel: string): Promise<string | null> {
  const r = remoteDe(pasta);
  return invoke<string | null>("read_text", { path: juntar(r.path, rel), remote: r.remote }).catch(() => null);
}

export type PrepCarregada = { prep: Preparacao; origem: Origem; sugerida: Preparacao };

export async function carregarPreparacao(raiz: string): Promise<PrepCarregada> {
  const r = remoteDe(raiz);
  const [repo, sinais] = await Promise.all([
    lerTexto(raiz, ARQUIVO_REPO),
    invoke<string[]>("copy_matching", { root: r.path, patterns: SINAIS, dest: null, remote: r.remote }).catch((): string[] => []),
  ]);
  const pj = sinais.includes("package.json") ? await lerTexto(raiz, "package.json") : null;
  const sugerida = sugerir(sinais, pj ?? undefined, powershell(raiz));
  const { prep, origem } = escolher(repo ? lerArquivoRepo(repo) : null, getSettings().preparacoes?.[raiz], sugerida);
  return { prep, origem, sugerida };
}

/** Guarda no Koda ou grava `.koda/worktree.json` no repositório principal (FR-007). */
export async function salvarPreparacao(raiz: string, prep: Preparacao, noRepositorio: boolean) {
  if (noRepositorio) {
    const r = remoteDe(raiz);
    await invoke("write_text", { path: juntar(r.path, ARQUIVO_REPO), text: paraArquivoRepo(prep), remote: r.remote });
  }
  updateSettings((x) => ({ ...x, preparacoes: { ...(x.preparacoes ?? {}), [raiz]: prep } }));
}

/** Copia os arquivos locais do repositório para o worktree (sem sobrescrever). */
export async function copiarArquivos(raiz: string, destino: string, padroes: string[]): Promise<string[]> {
  if (!padroes.length) return [];
  const r = remoteDe(raiz);
  return invoke<string[]>("copy_matching", { root: r.path, patterns: padroes, dest: separar(destino).path, remote: r.remote });
}

/**
 * Roda um comando no terminal `termId` e avisa quando ele termina, pelo marcador com o
 * código de saída. Devolve a função que para de acompanhar.
 */
export function rodarEsperando(termId: string, pasta: string, comando: string, aoTerminar: (codigo: number) => void): () => void {
  const marca = Math.random().toString(36).slice(2, 8);
  let buf = "";
  const parar = observar(termId, (t) => {
    buf = (buf + t).slice(-4000);
    const c = lerMarcador(buf, marca);
    if (c != null) { parar(); aoTerminar(c); }
  });
  rodarNoTerminal(termId, pasta, comMarcador(comando, marca, powershell(pasta))).catch(() => { parar(); aoTerminar(1); });
  return parar;
}

/* ---------------- Rodar ---------------- */

export function portaDoWorktree(caminho: string): number {
  let mapa: Record<string, number> = {};
  try { mapa = JSON.parse(localStorage.getItem("koda.portas") ?? "{}"); } catch { /* vazio */ }
  const r = portaPara(caminho, mapa);
  if (r.mapa !== mapa) localStorage.setItem("koda.portas", JSON.stringify(r.mapa));
  return r.porta;
}

/** Roda o comando de rodar com a porta do worktree; avisa os endereços que aparecerem na saída. */
export function rodarServidor(termId: string, pasta: string, comando: string, aoAcharUrl: (url: string) => void): { porta: number; parar: () => void } {
  const porta = portaDoWorktree(pasta);
  const m = remoteDe(pasta).maquina;
  const host = m ? hostDoAlvo(m.target) : undefined;
  let buf = "";
  const vistos = new Set<string>();
  const parar = observar(termId, (t) => {
    buf = (buf + t).slice(-4000);
    for (const u of urlsLocais(buf)) if (!vistos.has(u)) { vistos.add(u); aoAcharUrl(urlParaAbrir(u, host)); }
  });
  rodarNoTerminal(termId, pasta, comandoComPorta(comando, porta, powershell(pasta))).catch(() => {});
  return { porta, parar };
}

/** Roda um comando de shell na pasta (local ou remota) e devolve código e saída. */
export async function rodarComando(pasta: string, comando: string): Promise<{ code: number; stdout: string; stderr: string }> {
  const r = remoteDe(pasta);
  const ps = powershell(pasta);
  return invoke<{ code: number; stdout: string; stderr: string }>("run_capture", {
    program: ps ? "powershell" : "sh", args: ps ? ["-NoProfile", "-Command", comando] : ["-c", comando], cwd: r.path, env: null, remote: r.remote,
  }).catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
}

/** Comando de limpeza antes de remover o worktree (FR-008). */
export async function limparWorktree(caminho: string, raiz: string): Promise<string | null> {
  const { prep } = await carregarPreparacao(raiz);
  if (!prep.limpar) return null;
  const out = await rodarComando(caminho, prep.limpar);
  return out.code === 0 ? null : (out.stderr || out.stdout).trim().split("\n").slice(-3).join(" ") || "A limpeza falhou.";
}

