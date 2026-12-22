/**
 * SDD dentro do Koda (specs/011): features do Spec Kit, etapa de cada uma e o passo seguinte,
 * e a mensagem de cada passo para qualquer agente. Puro (testado direto no Node).
 */

export type Passo = "specify" | "clarify" | "plan" | "tasks" | "analyze" | "implement";

export const ROTULO_PASSO: Record<Passo, string> = {
  specify: "Especificar", clarify: "Esclarecer", plan: "Planejar", tasks: "Gerar tarefas", analyze: "Analisar", implement: "Implementar",
};

export type Tarefa = { id: string; texto: string; feita: boolean };
export type Etapa = "spec" | "plano" | "tarefas" | "pronta";

export type Feature = {
  pasta: string; // "011-sdd-no-koda"
  numero: string; // "011"
  nome: string; // "sdd no koda"
  titulo?: string; // primeiro "# " da spec
  status?: string; // linha **Status** da spec
  tem: { spec: boolean; plan: boolean; tasks: boolean };
  tarefas: Tarefa[];
  etapa: Etapa;
};

export const ROTULO_ETAPA: Record<Etapa, string> = { spec: "Spec", plano: "Plano", tarefas: "Tarefas", pronta: "Pronta" };

/** Caixas de `tasks.md`: "- [ ] T001 texto" / "- [x] …" (o id é opcional). */
export function lerTarefas(md: string): Tarefa[] {
  const out: Tarefa[] = [];
  let n = 0;
  for (const l of md.split(/\r?\n/)) {
    const m = /^\s*[-*]\s+\[([ xX])\]\s+(.*\S)\s*$/.exec(l);
    if (!m) continue;
    n++;
    const id = /^(T\d+[a-z]?)\b/.exec(m[2])?.[1] ?? `#${n}`;
    out.push({ id, texto: m[2].replace(/^T\d+[a-z]?\s*/, "").replace(/^\[P\]\s*/, ""), feita: m[1] !== " " });
  }
  return out;
}

/** Título e status da spec. */
export function lerSpec(md: string): { titulo?: string; status?: string } {
  const titulo = /^#\s+(.+)$/m.exec(md)?.[1]?.replace(/^(Especificação|Feature Specification):\s*/i, "").trim();
  const status = /^\*\*Status\*\*:\s*(.+)$/m.exec(md)?.[1]?.trim();
  return { titulo, status };
}

/** Troca a linha de status da spec (aprovar). Sem linha de status, põe uma depois do título. */
export function comStatus(md: string, status: string): string {
  if (/^\*\*Status\*\*:.*$/m.test(md)) return md.replace(/^\*\*Status\*\*:.*$/m, `**Status**: ${status}`);
  return md.replace(/^(#\s+.+\n)/m, `$1\n**Status**: ${status}\n`);
}

export const aprovada = (status?: string) => !!status && /aprovad|approved/i.test(status);

/** Features a partir da lista de arquivos (`git ls-files` de specs/) e do conteúdo lido. */
export function montarFeatures(arquivos: string[], conteudo: (caminho: string) => string | undefined): Feature[] {
  const pastas = new Map<string, Set<string>>();
  for (const a of arquivos) {
    const m = /^specs\/([^/]+)\/([^/]+)$/.exec(a.replace(/\\/g, "/"));
    if (!m) continue;
    if (!pastas.has(m[1])) pastas.set(m[1], new Set());
    pastas.get(m[1])!.add(m[2]);
  }
  const out: Feature[] = [];
  for (const [pasta, arqs] of pastas) {
    const tem = { spec: arqs.has("spec.md"), plan: arqs.has("plan.md"), tasks: arqs.has("tasks.md") };
    if (!tem.spec && !tem.plan && !tem.tasks) continue;
    const m = /^(\d+)[-_](.+)$/.exec(pasta);
    const spec = tem.spec ? lerSpec(conteudo(`specs/${pasta}/spec.md`) ?? "") : {};
    const tarefas = tem.tasks ? lerTarefas(conteudo(`specs/${pasta}/tasks.md`) ?? "") : [];
    const etapa: Etapa = tem.tasks ? (tarefas.length && tarefas.every((t) => t.feita) ? "pronta" : "tarefas") : tem.plan ? "plano" : "spec";
    out.push({ pasta, numero: m?.[1] ?? "", nome: (m?.[2] ?? pasta).replace(/[-_]+/g, " "), ...spec, tem, tarefas, etapa });
  }
  return out.sort((a, b) => b.numero.localeCompare(a.numero, undefined, { numeric: true }) || a.pasta.localeCompare(b.pasta));
}

/** O passo principal sugerido para a feature (FR-005). */
export function proximoPasso(f: Feature): Passo | null {
  if (f.etapa === "spec") return "plan"; // depois de aprovar
  if (f.etapa === "plano") return "tasks";
  if (f.etapa === "tarefas") return "implement";
  return null;
}

/** Instruções de uma skill do Spec Kit sem o cabeçalho, com os argumentos no lugar (FR-004). */
export function instrucoesDaSkill(skill: string, args: string): string {
  const corpo = skill.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
  return corpo.includes("$ARGUMENTS") ? corpo.split("$ARGUMENTS").join(args || "(nenhum)") : `${corpo}\n\nEntrada: ${args || "(nenhuma)"}`;
}

/** Mensagem do passo para o agente: o Claude usa a skill; os outros recebem as instruções dela. */
export function mensagemDoPasso(passo: Passo, engine: string, args: string, skill: string | null): { texto: string; resumo: string } {
  const resumo = `${ROTULO_PASSO[passo]} (Spec Kit)${args ? `: ${args}` : ""}`;
  if (engine === "claude" || !skill) return { texto: `/speckit-${passo}${args ? " " + args : ""}`, resumo };
  return {
    texto: `Siga o passo "${passo}" do método Spec Kit deste projeto. Instruções:\n\n${instrucoesDaSkill(skill, args)}`,
    resumo,
  };
}

/** Onde cada instalação do Spec Kit guarda as instruções do passo (a primeira que existir vale). */
export const caminhosDaSkill = (passo: Passo) => [
  `.claude/skills/speckit-${passo}/SKILL.md`,
  `.agents/skills/speckit-${passo}/SKILL.md`,
  `.codex/prompts/speckit.${passo}.md`,
  `.opencode/command/speckit.${passo}.md`,
  `.claude/commands/speckit.${passo}.md`,
];

/** `.specify/feature.json`: é por ele que os scripts do Spec Kit sabem qual feature é a atual. */
export const featureAtualJson = (pasta: string) => JSON.stringify({ feature_directory: `specs/${pasta}` }, null, 2) + "\n";

/** A branch aberta é de outra feature? (o código vai ser mexido nela) */
export const outraBranch = (branch: string, pasta: string) => !!branch && branch !== "HEAD" && branch !== pasta;

/** Comando oficial de instalação do Spec Kit (README do projeto github/spec-kit). */
export const COMANDO_INSTALAR = "uvx --from git+https://github.com/github/spec-kit.git specify init --here --ai claude";
