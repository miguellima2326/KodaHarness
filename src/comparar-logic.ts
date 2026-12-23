/**
 * Comparar agentes (specs/007): participantes, nomes de branch, estado de cada um,
 * leitura de numstat, quando avisar e o texto de referência. Puro (testado direto no Node).
 */
import type { EngineId, Item, Status } from "./types";

export type Participante = {
  id: string;
  engine: EngineId;
  model: string;
  /** Em espera (modo em etapas): só começa quando a pessoa chama. */
  espera?: boolean;
  /** Worktree e branch, depois de criados. A sessão é achada pela pasta. */
  cwd?: string;
  branch?: string;
  erro?: string;
  /** Worktree removido depois de escolher o vencedor. */
  descartado?: boolean;
};

export type Comparacao = {
  id: string;
  tarefa: string;
  /** Repositório de onde partiu (pasta, pode ser ssh://). */
  raiz: string;
  /** Branch e commit de partida. */
  origem: string;
  base: string;
  participantes: Participante[];
  vencedor?: string;
  /** Issue do GitHub de onde veio a tarefa (specs/009). */
  issue?: import("./issue-logic").IssueVinculada;
  criadaMs: number;
  /** Comando de testes do projeto (pedido uma vez). */
  testes?: string;
};

export const MIN_PARTICIPANTES = 2;
export const MAX_PARTICIPANTES = 4;

/** Por que não dá para comparar assim (ou null se está tudo certo). */
/** Nome curto da comparação (lista e cabeçalho): a issue, se veio de uma. */
export const tituloDaComparacao = (c: { tarefa: string; issue?: { numero: number; titulo: string } }) =>
  c.issue ? `#${c.issue.numero} ${c.issue.titulo}` : c.tarefa;

export function validar(tarefa: string, ps: Participante[]): string | null {
  if (!tarefa.trim()) return "Escreva a tarefa.";
  if (ps.length < MIN_PARTICIPANTES) return "Escolha pelo menos 2 participantes.";
  if (ps.length > MAX_PARTICIPANTES) return "No máximo 4 participantes.";
  if (!ps.some((p) => !p.espera)) return "Pelo menos um participante precisa começar agora.";
  return null;
}

/** Slug cortado em palavra inteira. */
function slug(t: string, max: number): string {
  const partes = t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  let out = "";
  for (const w of partes) {
    const prox = out ? `${out}-${w}` : w;
    if (prox.length > max) break;
    out = prox;
  }
  return out || (partes[0] ?? "").slice(0, max);
}

/** Nome do worktree de cada participante: cmp-<tarefa>-<id>-<agente>[-n] (sem repetir). */
export function nomeDoWorktree(tarefa: string, cmpId: string, p: Participante, todos: Participante[]): string {
  const mesmos = todos.filter((x) => x.engine === p.engine);
  const n = mesmos.length > 1 ? `-${mesmos.indexOf(p) + 1}` : "";
  return `cmp-${slug(tarefa, 20) || "tarefa"}-${cmpId.slice(0, 4)}-${p.engine}${n}`;
}

export type Estado = "removido" | "espera" | "criando" | "preparando" | "trabalhando" | "esperando" | "terminou" | "erro" | "novo";

export const ROTULO_ESTADO: Record<Estado, string> = {
  removido: "Worktree removido",
  espera: "Em espera",
  criando: "Criando worktree…",
  preparando: "Preparando…",
  trabalhando: "Trabalhando",
  esperando: "Esperando você",
  terminou: "Terminou",
  erro: "Erro",
  novo: "Começando…",
};

type SessaoMin = { status: Status; items: Item[]; prep?: { estado: string }; loaded?: boolean };

export function estadoDe(p: Participante, s: SessaoMin | undefined): Estado {
  if (p.descartado) return "removido";
  if (p.erro) return "erro";
  if (p.espera && !p.cwd) return "espera";
  if (!s) return p.cwd ? "novo" : "criando";
  if (s.prep && (s.prep.estado === "copiando" || s.prep.estado === "rodando")) return "preparando";
  if (s.status === "waiting") return "esperando";
  if (s.status === "running") return "trabalhando";
  // Sessão do histórico (depois de reabrir o Koda): as mensagens só são lidas ao abrir a conversa.
  if (s.loaded === false && !s.items.length) return "terminou";
  const ultimo = [...s.items].reverse().find((i) => i.kind !== "user");
  if (s.prep?.estado === "falhou" && !s.items.some((i) => i.kind === "text")) return "erro";
  if (ultimo?.kind === "notice" && ultimo.tone === "error") return "erro";
  if (!s.items.some((i) => i.kind === "text" || i.kind === "tool")) return "novo";
  return "terminou";
}

/** Todos os que começaram já pararam (terminou ou erro)? Os em espera não contam. */
export function todosPararam(estados: Estado[]): boolean {
  const ativos = estados.filter((e) => e !== "espera");
  return ativos.length > 0 && ativos.every((e) => e === "terminou" || e === "erro" || e === "removido");
}

/** Último texto do agente, curto, para a coluna. */
export function ultimaResposta(items: Item[], max = 280): string {
  const t = [...items].reverse().find((i) => i.kind === "text");
  if (!t || t.kind !== "text") return "";
  const limpo = t.text.replace(/```[\s\S]*?```/g, "[código]").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
  return limpo.length > max ? limpo.slice(0, max - 1).trimEnd() + "…" : limpo;
}

export type Numstat = { arquivos: { path: string; add: number; del: number }[]; add: number; del: number };

/** Lê `git diff --numstat` (binários vêm com "-"). */
export function lerNumstat(t: string): Numstat {
  const arquivos = t.split("\n").map((l) => l.replace(/\r$/, "")).filter(Boolean).map((l) => {
    const [a, d, ...resto] = l.split("\t");
    return { path: resto.join("\t").replace(/^.*\{(.*) => (.*)\}.*$/, (m, _x, y) => m.replace(/\{.*\}/, y)), add: a === "-" ? 0 : +a || 0, del: d === "-" ? 0 : +d || 0 };
  });
  return { arquivos, add: arquivos.reduce((s, f) => s + f.add, 0), del: arquivos.reduce((s, f) => s + f.del, 0) };
}

/** Separa um diff do git em blocos por arquivo: [caminho, texto]. */
export function separarDiff(t: string): [string, string][] {
  const out: [string, string][] = [];
  for (const bloco of t.split(/^(?=diff --git )/m)) {
    const m = /^diff --git a\/(.+?) b\/(.+)$/m.exec(bloco);
    if (m) out.push([m[2], bloco]);
  }
  return out;
}

/** Mensagem para um participante com o diff de outro como referência (FR-008). */
export function textoReferencia(nomeOutro: string, diff: string, pedido = "", maxLinhas = 400): string {
  const linhas = diff.replace(/\r/g, "").split("\n");
  const corte = linhas.length > maxLinhas;
  const corpo = linhas.slice(0, maxLinhas).join("\n");
  return `${pedido.trim() || `Veja como o ${nomeOutro} resolveu a mesma tarefa e aproveite o que for melhor no seu trabalho.`}\n\nAlterações do ${nomeOutro}:\n\n\`\`\`diff\n${corpo}\n\`\`\`${corte ? `\n\n(diff cortado: ${linhas.length - maxLinhas} linhas a mais)` : ""}`;
}

/** Quais participantes começam agora e quais ficam em espera (modo em etapas, FR-009). */
export function participantesPadrao(prontos: EngineId[], modelos: Partial<Record<EngineId, string>>, etapas: boolean): Participante[] {
  const ordem: EngineId[] = ["claude", "codex", "opencode", "agy"];
  const escolhidos = ordem.filter((e) => prontos.includes(e)).slice(0, 3);
  return escolhidos.map((engine, i) => ({
    id: `p${i + 1}`, engine, model: modelos[engine] ?? "",
    espera: etapas && engine === "claude" && escolhidos.length > 2 ? true : undefined,
  }));
}

/** Duração legível desde o início. */
export function duracao(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}min ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}min`;
}
