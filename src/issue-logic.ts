/**
 * Sessão a partir de uma issue do GitHub (specs/009): nomes, mensagem para o agente e
 * ligação com o PR. Puro (testado direto no Node).
 */

export type IssueResumo = {
  number: number;
  title: string;
  url: string;
  labels: { name: string }[];
  assignees: { login: string }[];
  comments: number;
  updatedAt: string;
};

export type IssueCompleta = {
  number: number;
  title: string;
  url: string;
  body: string;
  labels: { name: string }[];
  author?: { login: string };
  comments: { author?: { login: string }; body: string; createdAt?: string }[];
};

/** Issue guardada na sessão. */
export type IssueVinculada = { numero: number; titulo: string; url: string };

/** `gh issue list --json ...` (o JSON vem como lista; cada campo pode faltar). */
export function lerIssues(stdout: string): IssueResumo[] {
  let j: any;
  try { j = JSON.parse(stdout); } catch { return []; }
  if (!Array.isArray(j)) return [];
  return j.filter((i) => typeof i?.number === "number").map((i) => ({
    number: i.number, title: String(i.title ?? ""), url: String(i.url ?? ""),
    labels: Array.isArray(i.labels) ? i.labels : [], assignees: Array.isArray(i.assignees) ? i.assignees : [],
    comments: Array.isArray(i.comments) ? i.comments.length : Number(i.comments) || 0,
    updatedAt: String(i.updatedAt ?? ""),
  }));
}

export function lerIssue(stdout: string): IssueCompleta | null {
  let i: any;
  try { i = JSON.parse(stdout); } catch { return null; }
  if (typeof i?.number !== "number") return null;
  return {
    number: i.number, title: String(i.title ?? ""), url: String(i.url ?? ""), body: String(i.body ?? ""),
    labels: Array.isArray(i.labels) ? i.labels : [], author: i.author,
    comments: Array.isArray(i.comments) ? i.comments : [],
  };
}

/** Nome do worktree/branch: "12-validar-email-no-cadastro" (palavras inteiras, até ~40). */
export function nomeDaIssue(numero: number, titulo: string): string {
  const partes = titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  let out = String(numero);
  for (const w of partes) {
    if (`${out}-${w}`.length > 40) break;
    out = `${out}-${w}`;
  }
  return out;
}

export const tituloDaSessao = (numero: number, titulo: string) => `#${numero} ${titulo}`.slice(0, 80);

/** Primeira mensagem para o agente com a issue (FR-003). */
export function mensagemDaIssue(i: IssueCompleta, maxCorpo = 6000, maxComentarios = 5): string {
  const rotulos = i.labels.map((l) => l.name).filter(Boolean);
  let corpo = i.body.replace(/\r/g, "").trim();
  const cortado = corpo.length > maxCorpo;
  if (cortado) corpo = corpo.slice(0, maxCorpo).trimEnd();
  const partes = [
    `Resolva a issue #${i.number}: ${i.title}`,
    `Link: ${i.url}`,
  ];
  if (rotulos.length) partes.push(`Rótulos: ${rotulos.join(", ")}`);
  partes.push("", corpo ? `Descrição:\n\n${corpo}` : "Descrição: (vazia)");
  if (cortado) partes.push(`\n(Descrição cortada; veja o resto em ${i.url})`);
  const coms = i.comments.filter((c) => c.body?.trim()).slice(-maxComentarios);
  if (coms.length) {
    const antes = i.comments.length - coms.length;
    partes.push("", `Comentários${antes > 0 ? ` (os ${coms.length} mais recentes de ${i.comments.length})` : ""}:`);
    for (const c of coms) {
      const b = c.body.replace(/\r/g, "").trim();
      partes.push("", `@${c.author?.login ?? "alguém"}: ${b.length > 1500 ? b.slice(0, 1500).trimEnd() + " […]" : b}`);
    }
  }
  return partes.join("\n");
}

/** Descrição do PR com "Closes #N" (sem repetir) — FR-004. */
export function comCloses(descricao: string, numero: number): string {
  if (new RegExp(`\\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s+#${numero}\\b`, "i").test(descricao)) return descricao;
  return `Closes #${numero}\n\n${descricao}`.trimEnd() + "\n";
}

/** Título do PR a partir da issue (sem o "#N" do título da sessão). */
export const tituloDoPr = (iss: IssueVinculada) => iss.titulo.slice(0, 72);

/** Filtro local da lista (o `gh` já filtra por rótulo/responsável). */
export function filtrar(lista: IssueResumo[], busca: string): IssueResumo[] {
  const q = busca.trim().toLowerCase().replace(/^#/, "");
  if (!q) return lista;
  return lista.filter((i) => String(i.number) === q || i.title.toLowerCase().includes(q) || i.labels.some((l) => l.name.toLowerCase().includes(q)));
}

/** Issues de sessões cujo histórico vem do agente (Claude): guardadas pelo id dele. */
export function issuesGuardadas(raw: string | null): Record<string, IssueVinculada> {
  try { const j = JSON.parse(raw ?? "{}"); return j && typeof j === "object" && !Array.isArray(j) ? j : {}; } catch { return {}; }
}
