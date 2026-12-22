/**
 * Integração com o GitHub pelo `gh` (CLI oficial já logado) e pelo `git`.
 * Comandos e falhas tratadas: specs/001-github-no-koda/contracts/comandos-gh.md
 * Nunca faz merge, nunca força push, nunca adiciona atribuição em commits.
 */
import { invoke } from "@tauri-apps/api/core";
import { git } from "./git";
import { remoteDe } from "./remote";
import {
  jobDoLink, linkDaSaida, limparLog, situacaoDaVerificacao, situacaoDoPr,
  type FalhaDaEsteira, type GhEstado, type PedidoDePr, type PrDaSessao, type Verificacao,
} from "./github-logic";
import { lerIssue, lerIssues, type IssueCompleta, type IssueResumo } from "./issue-logic";

type Out = { code: number | null; stdout: string; stderr: string };

const ENV = { GH_PROMPT_DISABLED: "1", NO_COLOR: "1", GH_NO_UPDATE_NOTIFIER: "1", GH_SPINNER_DISABLED: "1" };

export function gh(cwd: string, args: string[]): Promise<Out> {
  let r;
  try { r = remoteDe(cwd); } catch (e) { return Promise.resolve({ code: 1, stdout: "", stderr: String(e) }); }
  return invoke<Out>("run_capture", { program: "gh", args, cwd: r.path, env: ENV, remote: r.remote });
}

const erroDe = (r: Out) => (r.stderr || r.stdout).trim().split("\n").filter(Boolean).slice(-3).join(" ");

/** sem-gh → sem-login → sem-github → ok (research §2). */
export async function ghEstado(cwd: string): Promise<GhEstado> {
  let remota;
  try { remota = remoteDe(cwd).maquina; } catch { return { tipo: "sem-github" }; }
  const bin = remota ? remota.bins?.gh ?? null : await invoke<string | null>("which_program", { name: "gh" }).catch(() => null);
  if (!bin) return { tipo: "sem-gh" };
  const auth = await gh(cwd, ["auth", "status", "--hostname", "github.com"]).catch(() => null);
  const txt = auth ? auth.stdout + auth.stderr : "";
  if (!auth || !/Logged in to github\.com/i.test(txt)) return { tipo: "sem-login" };
  const r = await gh(cwd, ["repo", "view", "--json", "nameWithOwner,defaultBranchRef"]).catch(() => null);
  if (!r || r.code !== 0) return { tipo: "sem-github" };
  try {
    const d = JSON.parse(r.stdout);
    return { tipo: "ok", repo: { nomeComDono: d.nameWithOwner, branchPadrao: d.defaultBranchRef?.name || "main" } };
  } catch {
    return { tipo: "sem-github" };
  }
}

/** PR mais recente da branch (inclusive aceito/fechado); null se não houver. */
export async function prDaBranch(cwd: string, branch: string): Promise<PrDaSessao | null> {
  const r = await gh(cwd, ["pr", "view", branch, "--json", "number,url,state,isDraft,baseRefName,headRefName,title"]);
  if (r.code !== 0) return null; // "no pull requests found" ou sem acesso
  try {
    const d = JSON.parse(r.stdout);
    return {
      numero: d.number, titulo: d.title, url: d.url,
      situacao: situacaoDoPr(d.state, !!d.isDraft), origem: d.headRefName, destino: d.baseRefName,
    };
  } catch {
    return null;
  }
}

export async function verificacoes(cwd: string, numero: number): Promise<Verificacao[]> {
  const r = await gh(cwd, ["pr", "checks", String(numero), "--json", "name,state,bucket,link,workflow"]);
  // `gh pr checks` sai com código 8 quando há verificação rodando e 1 quando alguma falhou: o JSON vem igual.
  try {
    const d = JSON.parse(r.stdout) as { name: string; bucket: string; link: string }[];
    return d.map((c) => ({ nome: c.name, situacao: situacaoDaVerificacao(c.bucket), link: c.link, job: jobDoLink(c.link) }));
  } catch {
    return [];
  }
}

export async function branchAtual(cwd: string): Promise<string> {
  const r = await git(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return r.code === 0 ? r.stdout.trim() : "";
}

/** Branches do remoto origin (sem HEAD). */
export async function branchesRemotas(cwd: string): Promise<string[]> {
  const r = await git(cwd, ["for-each-ref", "--format=%(refname:lstrip=3)", "refs/remotes/origin"]);
  return r.stdout.replace(/\r/g, "").split("\n").map((s) => s.trim()).filter((s) => s && s !== "HEAD");
}

/** Todas as branches conhecidas (locais e remotas), para não repetir nome. */
export async function branchesExistentes(cwd: string): Promise<string[]> {
  const r = await git(cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);
  const locais = r.stdout.replace(/\r/g, "").split("\n").map((s) => s.trim()).filter(Boolean);
  return [...locais, ...(await branchesRemotas(cwd))];
}

export const chavePreferencia = (repo: string) => `koda.prBase.${repo}`;

export type ResultadoPr =
  | { ok: true; url: string; reaproveitado: boolean; branch: string }
  | { ok: false; etapa: string; erro: string };

/**
 * Sequência da research §6. Para no primeiro erro sem desfazer nada local:
 * o commit continua na branch mesmo se o envio ou o PR falharem.
 */
export async function abrirPr(cwd: string, repo: string, pedido: PedidoDePr): Promise<ResultadoPr> {
  let branch = await branchAtual(cwd);

  if (pedido.branchNova) {
    const r = await git(cwd, ["switch", "-c", pedido.branchNova]);
    if (r.code !== 0) return { ok: false, etapa: "criar a branch", erro: erroDe(r) };
    branch = pedido.branchNova;
  }

  const st = await git(cwd, ["status", "--porcelain=v1", "-uall"]);
  if (st.stdout.trim()) {
    const add = await git(cwd, ["add", "-A"]);
    if (add.code !== 0) return { ok: false, etapa: "preparar o commit", erro: erroDe(add) };
    // Commit simples: identidade git da pessoa, sem trailers (FR-004).
    const c = await git(cwd, ["commit", "-m", pedido.titulo]);
    if (c.code !== 0) return { ok: false, etapa: "fazer o commit", erro: erroDe(c) };
  }

  const push = await git(cwd, ["push", "-u", "origin", branch]);
  if (push.code !== 0) return { ok: false, etapa: "enviar para o GitHub", erro: erroDe(push) };

  const existente = await prDaBranch(cwd, branch);
  if (existente && (existente.situacao === "aberto" || existente.situacao === "rascunho")) {
    return { ok: true, url: existente.url, reaproveitado: true, branch };
  }

  const pr = await gh(cwd, ["pr", "create", "--base", pedido.destino, "--head", branch, "--title", pedido.titulo, "--body", pedido.descricao || " "]);
  const url = linkDaSaida(pr.stdout + "\n" + pr.stderr);
  if (pr.code !== 0 || !url) {
    // Corrida: alguém abriu o PR no meio do caminho.
    const depois = await prDaBranch(cwd, branch);
    if (depois && (depois.situacao === "aberto" || depois.situacao === "rascunho")) return { ok: true, url: depois.url, reaproveitado: true, branch };
    return { ok: false, etapa: "abrir o PR", erro: erroDe(pr) || "o GitHub não devolveu o link do PR" };
  }
  try { localStorage.setItem(chavePreferencia(repo), pedido.destino); } catch { /* sem armazenamento */ }
  return { ok: true, url, reaproveitado: false, branch };
}

/** Log das etapas que falharam de uma verificação, já limpo (research §5). */
export async function logDaFalha(cwd: string, v: Verificacao): Promise<FalhaDaEsteira> {
  if (!v.job) return { verificacao: v.nome, passo: "", linhas: "(não encontrei o log desta verificação)" };
  const r = await gh(cwd, ["run", "view", "--job", String(v.job), "--log-failed"]);
  const { passo, linhas } = limparLog(r.stdout);
  return { verificacao: v.nome, passo, linhas: linhas || erroDe(r) || "(log indisponível)" };
}

/** Abre um link no navegador padrão. */
export function abrirNoNavegador(url: string) {
  import("@tauri-apps/plugin-opener").then((m) => m.openUrl(url)).catch(() => window.open(url, "_blank"));
}

/* ---------------- issues (specs/009) ---------------- */

const CAMPOS_LISTA = "number,title,url,labels,assignees,comments,updatedAt";

/** Issues abertas do repositório da pasta. */
export async function listarIssues(cwd: string, f: { minhas?: boolean; rotulo?: string } = {}): Promise<{ ok: true; issues: IssueResumo[] } | { ok: false; erro: string }> {
  const args = ["issue", "list", "--state", "open", "--limit", "100", "--json", CAMPOS_LISTA];
  if (f.minhas) args.push("--assignee", "@me");
  if (f.rotulo) args.push("--label", f.rotulo);
  const r = await gh(cwd, args);
  if (r.code !== 0) return { ok: false, erro: erroDe(r) || "Não consegui listar as issues." };
  return { ok: true, issues: lerIssues(r.stdout) };
}

export async function lerUmaIssue(cwd: string, numero: number): Promise<IssueCompleta | null> {
  const r = await gh(cwd, ["issue", "view", String(numero), "--json", "number,title,url,body,labels,author,comments"]);
  return r.code === 0 ? lerIssue(r.stdout) : null;
}

/** Comenta e se atribui na issue (opcional, FR-005). Devolve o erro, se houver. */
export async function avisarNaIssue(cwd: string, numero: number, branch?: string): Promise<string | null> {
  const c = await gh(cwd, ["issue", "comment", String(numero), "--body", `Em andamento no Koda${branch ? ` (branch \`${branch}\`)` : ""}.`]);
  if (c.code !== 0) return erroDe(c) || "Não consegui comentar.";
  const a = await gh(cwd, ["issue", "edit", String(numero), "--add-assignee", "@me"]);
  return a.code === 0 ? null : erroDe(a) || "Não consegui me atribuir.";
}
