/**
 * SDD dentro do Koda (specs/011): lê as features do Spec Kit na pasta do projeto (local ou
 * remota) e as instruções de cada passo. Regras em sdd-logic.ts.
 */
import { invoke } from "@tauri-apps/api/core";
import { git } from "./git";
import { remoteDe } from "./remote";
/** Caminho dentro do projeto (não confundir com juntar() de remote-logic, que monta ssh://). */
const noProjeto = (raiz: string, rel: string) => `${raiz.replace(/[\\/]+$/, "")}/${rel}`;
import { caminhosDaSkill, comStatus, featureAtualJson, montarFeatures, type Feature, type Passo } from "./sdd-logic";

async function lerTexto(raiz: string, rel: string): Promise<string | null> {
  try {
    const r = remoteDe(raiz);
    return await invoke<string | null>("read_text", { path: noProjeto(r.path, rel), remote: r.remote });
  } catch { return null; }
}

/** Pasta do checkout atual (a da branch da feature, também em worktree). */
export async function raizDoCheckout(cwd: string): Promise<string | null> {
  const r = await git(cwd, ["rev-parse", "--show-toplevel"]).catch(() => null);
  if (!r || r.code !== 0) return null;
  const top = r.stdout.trim().replace(/\\/g, "/");
  return remoteDe(cwd).remote ? cwd.replace(/^(ssh:\/\/[^/]+).*/, "$1") + top : top;
}

export type Projeto = { specKit: boolean; features: Feature[]; branch: string };

/** Features de specs/ (versionadas e novas ainda sem commit) e se o projeto usa Spec Kit. */
export async function lerProjeto(raiz: string): Promise<Projeto> {
  const [ls, br, opts] = await Promise.all([
    git(raiz, ["ls-files", "--cached", "--others", "--exclude-standard", "--", "specs", ".specify"]).catch(() => null),
    git(raiz, ["rev-parse", "--abbrev-ref", "HEAD"]).catch(() => null),
    lerTexto(raiz, ".specify/init-options.json"),
  ]);
  const arquivos = ls && ls.code === 0 ? ls.stdout.split("\n").map((x) => x.trim()).filter(Boolean) : [];
  const specKit = opts != null || arquivos.some((a) => a.startsWith(".specify/"));
  const precisa = [...new Set(arquivos.filter((a) => /^specs\/[^/]+\/(spec|tasks)\.md$/.test(a)))];
  const textos = new Map<string, string>();
  await Promise.all(precisa.map(async (a) => { const t = await lerTexto(raiz, a); if (t != null) textos.set(a, t); }));
  return { specKit, features: montarFeatures(arquivos, (p) => textos.get(p)), branch: br?.code === 0 ? br.stdout.trim() : "" };
}

export const lerDoc = (raiz: string, pasta: string, arquivo: "spec.md" | "plan.md" | "tasks.md") => lerTexto(raiz, `specs/${pasta}/${arquivo}`);

/** Instruções do passo, de onde o Spec Kit do projeto as guardou (FR-004). */
export async function lerSkill(raiz: string, passo: Passo): Promise<string | null> {
  for (const c of caminhosDaSkill(passo)) {
    const t = await lerTexto(raiz, c);
    if (t) return t;
  }
  return null;
}

/** Diz ao Spec Kit qual feature é a atual antes de mandar um passo dela. */
export async function marcarFeatureAtual(raiz: string, pasta: string): Promise<void> {
  const r = remoteDe(raiz);
  await invoke("write_text", { path: noProjeto(r.path, ".specify/feature.json"), text: featureAtualJson(pasta), remote: r.remote });
}

/** Marca a spec como aprovada (linha **Status**), antes de planejar (FR-005). */
export async function aprovarSpec(raiz: string, pasta: string): Promise<void> {
  const rel = `specs/${pasta}/spec.md`;
  const t = await lerTexto(raiz, rel);
  if (t == null) throw new Error("spec.md não encontrada");
  const r = remoteDe(raiz);
  const data = new Date().toLocaleDateString("pt-BR");
  await invoke("write_text", { path: noProjeto(r.path, rel), text: comStatus(t, `Aprovada em ${data}`), remote: r.remote });
}
