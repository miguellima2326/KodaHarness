// Projeto = pasta principal; os worktrees do Koda (<repo>.worktrees/<nome>) pertencem a ela. Puro e testado.

export function raizDoProjeto(cwd: string): string {
  const raiz = cwd.replace(/\.worktrees[\\/].*$/, "");
  return raiz.replace(/(.)[\\/]+$/, "$1");
}

export function nomeInvalido(nome: string): string | null {
  const n = nome.trim();
  if (!n) return "Dê um nome ao projeto.";
  if (n === "." || n === ".." || /[\\/:*?"<>|]/.test(n)) return "O nome não pode ter / \\ : * ? \" < > |";
  return null;
}

export const juntarPasta = (pai: string, nome: string) => `${pai.replace(/[\\/]+$/, "")}/${nome.trim()}`;

/** Projetos usados por último (mais os criados pelo Koda), sem repetir. */
export function pastasRecentes(sessoes: { cwd: string; updatedMs: number }[], projetos: string[], max = 5): string[] {
  const usados = [...sessoes].sort((a, b) => b.updatedMs - a.updatedMs).map((s) => raizDoProjeto(s.cwd));
  return [...new Set([...usados, ...projetos].filter(Boolean))].slice(0, max);
}
