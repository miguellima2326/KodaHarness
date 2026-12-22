/**
 * Comparar agentes (specs/007): guardar comparações, "fotos" dos worktrees (tree do git com
 * tudo, até arquivos novos), diffs, trazer o vencedor sem commit e descartar os outros.
 * Regras puras em comparar-logic.ts.
 */
import { invoke } from "@tauri-apps/api/core";
import { git, removeWorktree, worktreeInfo } from "./git";
import { remoteDe } from "./remote";
import { limparWorktree } from "./worktree";
import { lerNumstat, type Comparacao, type Numstat } from "./comparar-logic";

type Out = { code: number; stdout: string; stderr: string };
const CHAVE = "koda.comparacoes";

export function listarComparacoes(): Comparacao[] {
  try { return JSON.parse(localStorage.getItem(CHAVE) ?? "[]"); } catch { return []; }
}
export function guardarComparacoes(l: Comparacao[]) {
  localStorage.setItem(CHAVE, JSON.stringify(l));
  window.dispatchEvent(new Event("koda-comparacoes"));
}
export function mudarComparacao(id: string, f: (c: Comparacao) => Comparacao | null) {
  const l = listarComparacoes().flatMap((c) => (c.id === id ? (f(c) ?? []) : [c]));
  guardarComparacoes(l);
}

/** git com variáveis de ambiente (para o índice temporário). */
function gitEnv(cwd: string, args: string[], env: Record<string, string>): Promise<Out> {
  const r = remoteDe(cwd);
  return invoke<Out>("run_capture", { program: "git", args, cwd: r.path, env, remote: r.remote });
}

/** Ponto de partida: branch, commit e se há alterações não commitadas. */
export async function pontoDePartida(raiz: string): Promise<{ origem: string; base: string; sujo: boolean } | { erro: string }> {
  const [br, head, st] = await Promise.all([
    git(raiz, ["rev-parse", "--abbrev-ref", "HEAD"]), git(raiz, ["rev-parse", "HEAD"]), git(raiz, ["status", "--porcelain"]),
  ]);
  if (head.code !== 0) return { erro: "Essa pasta não é um repositório git com commits." };
  return { origem: br.stdout.trim(), base: head.stdout.trim(), sujo: st.stdout.trim() !== "" };
}

/**
 * "Foto" do worktree: um tree do git com o estado atual da pasta, inclusive arquivos novos
 * ainda não adicionados, feito num índice à parte (o índice do agente não é tocado).
 */
export async function foto(cwd: string): Promise<string> {
  const idx = await git(cwd, ["rev-parse", "--path-format=absolute", "--git-path", "koda-cmp-index"]);
  if (idx.code !== 0) throw new Error((idx.stderr || "não achei o repositório").trim());
  const env = { GIT_INDEX_FILE: idx.stdout.trim() };
  for (const args of [["read-tree", "HEAD"], ["add", "-A"]]) {
    const r = await gitEnv(cwd, args, env);
    if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
  }
  const w = await gitEnv(cwd, ["write-tree"], env);
  if (w.code !== 0) throw new Error((w.stderr || w.stdout).trim());
  return w.stdout.trim();
}

export async function resumoDoParticipante(cwd: string, base: string): Promise<Numstat & { tree: string }> {
  const tree = await foto(cwd);
  const r = await git(cwd, ["diff", "--numstat", "-M", base, tree]);
  return { ...lerNumstat(r.stdout), tree };
}

/** Diff entre dois pontos (commit ou tree) do mesmo repositório. */
export async function diffEntre(cwd: string, de: string, para: string): Promise<string> {
  const r = await git(cwd, ["diff", "--no-color", "--no-ext-diff", "-M", de, para]);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
  return r.stdout;
}

/**
 * Traz as alterações do vencedor para a branch atual do repositório de origem, sem commitar.
 * Recusa com alterações locais; em conflito, desfaz tudo (FR-006, SC-003).
 */
export async function trazerAlteracoes(c: Comparacao, cwdVencedor: string): Promise<{ ok: true; branch: string } | { ok: false; erro: string; conflito?: boolean }> {
  const st = await git(c.raiz, ["status", "--porcelain"]);
  if (st.stdout.trim()) return { ok: false, erro: "O repositório de origem tem alterações não commitadas. Commite ou guarde (git stash) antes de trazer." };
  const tree = await foto(cwdVencedor);
  // Commit solto (fora de qualquer branch), só para o cherry-pick saber de onde vem o diff.
  const id = { GIT_AUTHOR_NAME: "Koda", GIT_AUTHOR_EMAIL: "koda@localhost", GIT_COMMITTER_NAME: "Koda", GIT_COMMITTER_EMAIL: "koda@localhost" };
  const cm = await gitEnv(c.raiz, ["commit-tree", tree, "-p", c.base, "-m", `Comparação: ${c.tarefa}`], id);
  if (cm.code !== 0) return { ok: false, erro: (cm.stderr || cm.stdout).trim() };
  const cp = await gitEnv(c.raiz, ["cherry-pick", "--no-commit", cm.stdout.trim()], id);
  if (cp.code !== 0) {
    // Com --no-commit não existe "cherry-pick --abort"; como o repositório estava limpo, isto volta tudo.
    await git(c.raiz, ["reset", "--merge"]);
    return { ok: false, conflito: /conflict|conflito/i.test(cp.stdout + cp.stderr), erro: "As alterações conflitam com o que mudou na branch de origem. Nada foi aplicado." };
  }
  // Tira do índice: a pessoa revisa e commita como quiser.
  await git(c.raiz, ["reset", "-q"]);
  const br = await git(c.raiz, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return { ok: true, branch: br.stdout.trim() };
}

/** Remove o worktree de um participante (limpeza da 006; branch sem merge é mantida). */
export async function descartarWorktree(cwd: string): Promise<string | null> {
  const w = await worktreeInfo(cwd).catch(() => null);
  if (!w) return null;
  await limparWorktree(w.path, w.mainRoot).catch(() => null);
  const r = await removeWorktree(w, { force: true, deleteBranch: true });
  return r.ok ? null : r.error ?? "Não consegui remover o worktree.";
}
