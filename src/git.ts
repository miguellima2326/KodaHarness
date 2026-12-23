import { invoke } from "@tauri-apps/api/core";
import type { FilePatch, Hunk } from "./types";
import { remoteDe } from "./remote";
import { ehRemota, rebasear, separar } from "./remote-logic";
import { comandosDoCommit } from "./commit-logic";
import { juntarPasta } from "./projeto-logic";

type Out = { code: number; stdout: string; stderr: string };

/**
 * Roda o git na máquina da pasta. Pastas e argumentos `ssh://…` viram caminhos reais;
 * caminhos que o git devolve são marcados de volta com `rebasear` (research §7).
 */
export function git(cwd: string, args: string[]): Promise<Out> {
  let r;
  try { r = remoteDe(cwd); } catch (e) { return Promise.resolve({ code: 1, stdout: "", stderr: String(e) }); }
  const real = args.map((a) => (ehRemota(a) ? separar(a).path : a));
  return invoke<Out>("run_capture", { program: "git", args: real, cwd: r.path, env: null, remote: r.remote });
}

export type FileStatus = "M" | "A" | "D" | "R" | "?" | "U";
export type ChangedFile = { path: string; status: FileStatus; added: number; removed: number; from?: string };

export type RepoState =
  | { kind: "none" }
  | { kind: "repo"; root: string; branch: string; files: ChangedFile[]; ahead: number; hasHead: boolean };

export async function repoState(cwd: string): Promise<RepoState> {
  const top = await git(cwd, ["rev-parse", "--show-toplevel"]).catch(() => null);
  if (!top || top.code !== 0) return { kind: "none" };
  const root = rebasear(cwd, top.stdout.trim().replace(/\\/g, "/"));
  const [st, br, num, ahead] = await Promise.all([
    git(root, ["-c", "core.quotepath=false", "status", "--porcelain=v1", "-uall"]),
    git(root, ["rev-parse", "--abbrev-ref", "HEAD"]),
    git(root, ["-c", "core.quotepath=false", "diff", "HEAD", "--numstat"]),
    git(root, ["rev-list", "--count", "@{upstream}..HEAD"]),
  ]);
  const hasHead = br.code === 0 && br.stdout.trim() !== "HEAD";
  const stats = new Map<string, [number, number]>();
  for (const l of num.stdout.replace(/\r/g, "").split("\n")) {
    const m = l.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (m) stats.set(m[3].replace(/^.*\{.* => (.*)\}.*$/, "$1"), [+m[1] || 0, +m[2] || 0]);
  }
  const files: ChangedFile[] = [];
  for (const l of st.stdout.replace(/\r/g, "").split("\n")) {
    if (l.length < 4) continue;
    const xy = l.slice(0, 2);
    let path = l.slice(3);
    let from: string | undefined;
    if (path.includes(" -> ")) [from, path] = path.split(" -> ");
    path = path.replace(/^"(.*)"$/, "$1");
    const status: FileStatus =
      xy === "??" ? "?" : xy.includes("U") ? "U" : xy.includes("D") ? "D" : xy.includes("R") ? "R" : xy.includes("A") ? "A" : "M";
    const [added, removed] = stats.get(path) ?? [0, 0];
    files.push({ path, status, added, removed, from });
  }
  return {
    kind: "repo", root, files, hasHead,
    branch: hasHead ? br.stdout.trim() : "(sem commits)",
    ahead: ahead.code === 0 ? parseInt(ahead.stdout) || 0 : 0,
  };
}

/** Converte um diff unificado do git nos mesmos hunks usados pelas edições dos agentes. */
export function parseUnified(text: string, path: string): FilePatch {
  const hunks: Hunk[] = [];
  let cur: Hunk | null = null;
  let kind: FilePatch["kind"] = "update";
  for (const l of text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n")) {
    if (l.startsWith("new file mode") || l.startsWith("--- /dev/null")) kind = "create";
    const m = l.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (m) {
      cur = { oldStart: +m[1], oldLines: m[2] === undefined ? 1 : +m[2], newStart: +m[3], newLines: m[4] === undefined ? 1 : +m[4], lines: [] };
      hunks.push(cur);
      continue;
    }
    if (!cur) continue;
    if (l.startsWith("\\")) continue;
    if (l.startsWith("+") || l.startsWith("-") || l.startsWith(" ")) cur.lines.push(l);
  }
  return { path, kind, hunks };
}

export async function fileDiff(root: string, f: ChangedFile, hasHead: boolean): Promise<FilePatch> {
  const abs = `${root}/${f.path}`;
  if (f.status === "?") {
    const r = await git(root, ["diff", "--no-color", "--no-ext-diff", "--no-index", "--", "/dev/null", f.path]);
    const p = parseUnified(r.stdout, abs);
    return { ...p, kind: "create" };
  }
  const args = hasHead
    ? ["diff", "--no-color", "--no-ext-diff", "-U3", "HEAD", "--", f.path]
    : ["diff", "--no-color", "--no-ext-diff", "-U3", "--cached", "--", f.path];
  const r = await git(root, args);
  return parseUnified(r.stdout, abs);
}

export async function commitAll(root: string, message: string): Promise<Out> {
  const add = await git(root, ["add", "-A"]);
  if (add.code !== 0) return add;
  return git(root, ["commit", "-m", message]);
}

/** Commit só destes arquivos; o resto fica como está. */
export async function commitArquivos(root: string, message: string, arquivos: ChangedFile[]): Promise<Out> {
  let r: Out = { code: 1, stdout: "", stderr: "Nenhum arquivo marcado." };
  for (const args of comandosDoCommit(arquivos, message)) {
    r = await git(root, args);
    if (r.code !== 0) break;
  }
  return r;
}

/** Pasta nova com `git init` e um commit vazio (sem ele não dá para criar worktree). */
export async function criarProjeto(pai: string, nome: string): Promise<{ ok: true; path: string; aviso?: string } | { ok: false; error: string }> {
  const path = juntarPasta(pai, nome);
  const existe = await git(path, ["--version"]).then((r) => r.code === 0).catch(() => false);
  if (existe) return { ok: false, error: "Já existe uma pasta com esse nome. Escolha outro, ou abra-a em Nova sessão." };
  const init = await git(pai, ["init", "-q", nome]);
  if (init.code !== 0) return { ok: false, error: (init.stderr || init.stdout).trim() };
  const c = await git(path, ["commit", "--allow-empty", "-q", "-m", "início do projeto"]);
  return { ok: true, path, aviso: c.code === 0 ? undefined : "Projeto criado, mas sem o primeiro commit (confira user.name e user.email no git). Sem ele não há worktree." };
}

/** Cria um worktree novo numa branch nova, ao lado do repositório (pasta <repo>.worktrees/<nome>). */
export async function createWorktree(cwd: string, name: string): Promise<{ ok: true; path: string; branch: string } | { ok: false; error: string }> {
  const top = await git(cwd, ["rev-parse", "--show-toplevel"]);
  if (top.code !== 0) return { ok: false, error: "Essa pasta não é um repositório git." };
  const root = rebasear(cwd, top.stdout.trim());
  const head = await git(root, ["rev-parse", "--verify", "HEAD"]);
  if (head.code !== 0) return { ok: false, error: "O repositório ainda não tem nenhum commit." };
  const slug = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "sessao";
  const branch = `koda/${slug}`;
  const path = `${root}.worktrees/${slug}`;
  const r = await git(root, ["worktree", "add", "-b", branch, path, "HEAD"]);
  if (r.code !== 0) return { ok: false, error: (r.stderr || r.stdout).trim() };
  return { ok: true, path, branch };
}

export type WorktreeInfo = { path: string; mainRoot: string; branch: string; dirty: number };

/** Se a pasta é um worktree extra (não o repositório principal), devolve os dados dele. */
export async function worktreeInfo(cwd: string): Promise<WorktreeInfo | null> {
  const r = await git(cwd, ["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir", "--show-toplevel"]).catch(() => null);
  if (!r || r.code !== 0) return null;
  const [gitDir, commonDir, top] = r.stdout.replace(/\r/g, "").trim().split("\n").map((s) => rebasear(cwd, s.replace(/\\/g, "/")));
  if (!gitDir || gitDir === commonDir) return null;
  const mainRoot = commonDir.replace(/\/\.git\/?$/, "");
  const [br, st] = await Promise.all([
    git(top, ["rev-parse", "--abbrev-ref", "HEAD"]),
    git(top, ["status", "--porcelain=v1", "-uall"]),
  ]);
  return {
    path: top, mainRoot,
    branch: br.code === 0 ? br.stdout.trim() : "",
    dirty: st.stdout.split("\n").filter((l) => l.trim()).length,
  };
}

/** Remove o worktree (e, se pedido, a branch dele). `force` descarta alterações não commitadas. */
export async function removeWorktree(w: WorktreeInfo, opts: { force: boolean; deleteBranch: boolean }): Promise<{ ok: boolean; error?: string; branchKept?: string }> {
  const args = ["worktree", "remove", ...(opts.force ? ["--force"] : []), w.path];
  const r = await git(w.mainRoot, args);
  if (r.code !== 0) return { ok: false, error: (r.stderr || r.stdout).trim() };
  if (opts.deleteBranch && w.branch && w.branch !== "HEAD") {
    // Sempre -d: só apaga se a branch já entrou em outra; senão mantém e avisa.
    // (o `force` acima é só para os arquivos da pasta, nunca para commits da branch)
    const b = await git(w.mainRoot, ["branch", "-d", w.branch]);
    if (b.code !== 0) return { ok: true, branchKept: w.branch };
  }
  return { ok: true };
}
