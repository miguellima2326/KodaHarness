/**
 * Regras puras dos avisos: preferências, textos, rajadas e pendências.
 * Ver specs/004-notificacoes-melhores. Sem imports de runtime (testado direto no Node).
 */

export type TipoAviso = "done" | "error" | "permission" | "question" | "connection";

/** O que o adaptador relata. */
export type EventoBruto = { kind: TipoAviso; text?: string; tool?: string; input?: any; requestId?: string };

export type PrefsAviso = {
  done: boolean; permission: boolean; question: boolean; error: boolean; connection: boolean;
  sound: boolean;
  /** "Terminou" só avisa se o turno durou pelo menos isso (segundos). 0 = sempre. */
  minSeconds: number;
};

export const PREFS_PADRAO: PrefsAviso = { done: true, permission: true, question: true, error: true, connection: true, sound: true, minSeconds: 0 };

/** Junta a chave geral antiga (`notifications`) com as novas preferências (FR-013). */
export function prefsDe(geral: boolean | undefined, p?: Partial<PrefsAviso>): PrefsAviso & { ligado: boolean } {
  return { ...PREFS_PADRAO, ...(p ?? {}), ligado: geral !== false };
}

/** Texto curto, sem markdown nem código, em até `max` caracteres (FR-002). */
export function resumo(texto: string, max = 140): string {
  let t = (texto ?? "")
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(\S[^]*?\S|\S)\1/g, "$2")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > max) t = t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  return t;
}

const curto = (s: string, max = 90) => (s.length > max ? s.slice(0, max - 1) + "…" : s);
const nomeArquivo = (p: string) => String(p ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "";

/** Perguntas do agente para a pessoa (não são permissões; FR-004). */
export const ehPergunta = (tool?: string) => tool === "AskUserQuestion";

export function textoPergunta(input: any): string {
  const q = input?.questions?.[0]?.question ?? input?.question ?? "";
  return resumo(String(q), 140);
}

/** Descreve em linguagem simples o que o agente quer fazer (FR-003). */
export function descreverPermissao(tool: string | undefined, input: any): string {
  const t = tool ?? "";
  const i = input ?? {};
  switch (t) {
    case "Bash": return i.command ? `quer rodar \`${curto(String(i.command).split("\n")[0])}\`` : "quer rodar um comando";
    case "Edit": case "MultiEdit": case "Write": case "NotebookEdit":
      return i.file_path || i.notebook_path ? `quer ${t === "Write" ? "criar/gravar" : "editar"} ${nomeArquivo(i.file_path ?? i.notebook_path)}` : "quer editar um arquivo";
    case "Read": return i.file_path ? `quer ler ${nomeArquivo(i.file_path)}` : "quer ler um arquivo";
    case "WebFetch": return i.url ? `quer abrir ${curto(String(i.url), 70)}` : "quer abrir um endereço";
    case "WebSearch": return i.query ? `quer pesquisar "${curto(String(i.query), 60)}"` : "quer pesquisar na web";
    case "ExitPlanMode": return "quer que você aprove o plano";
    case "Task": case "Agent": return "quer iniciar um subagente";
    case "AskUserQuestion": {
      const q = Array.isArray(i.questions) ? i.questions : [];
      return q.length > 1 ? `tem ${q.length} perguntas para você` : q[0]?.question ? `pergunta: ${curto(String(q[0].question), 80)}` : "tem uma pergunta";
    }
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(t);
  if (mcp) return `quer usar ${mcp[2]} (${mcp[1]})`;
  if (t) return `pede permissão: ${curto(t)}`;
  return "pede permissão";
}

/** `pedido`: aviso de permissão com botões (specs/010); chave identifica o pedido. */
export type Aviso = { tipo: TipoAviso; localId: string; titulo: string; corpo: string; pedido?: { chave: string; botoes: [string, string][] } };

const CABECALHO: Record<TipoAviso, string> = {
  done: "terminou", error: "deu erro", permission: "esperando você", question: "tem uma pergunta", connection: "conexão caiu",
};

/** Monta o aviso: "Claude · cockpit" + o que aconteceu (FR-001). */
export function montarAviso(localId: string, agente: string, projeto: string, e: EventoBruto, maquina?: string): Aviso {
  const titulo = `${agente} · ${projeto} ${e.kind === "done" ? "terminou" : "— " + CABECALHO[e.kind]}`;
  let corpo = "";
  switch (e.kind) {
    case "done": corpo = resumo(e.text ?? "") || "Pronto."; break;
    case "error": corpo = resumo(e.text ?? "") || "A sessão terminou com erro."; break;
    case "question": corpo = textoPergunta(e.input) || "O agente quer que você escolha uma opção."; break;
    case "permission": corpo = descreverPermissao(e.tool, e.input); corpo = corpo[0].toUpperCase() + corpo.slice(1); break;
    case "connection": corpo = `Perdi a conexão com ${maquina ?? "a máquina remota"}. Envie uma mensagem para reconectar.`; break;
  }
  return { tipo: e.kind, localId, titulo, corpo };
}

/** Classifica o evento do adaptador: permissão de AskUserQuestion vira pergunta. */
export function classificar(e: EventoBruto): EventoBruto {
  return e.kind === "permission" && ehPergunta(e.tool) ? { ...e, kind: "question" } : e;
}

/** Filtro: tipo ligado, tarefa rápida, sessão em foco (FR-007/008). */
export function deveAvisar(tipo: TipoAviso, p: PrefsAviso & { ligado: boolean }, duracaoMs: number | null, olhandoEssa: boolean): boolean {
  if (!p.ligado || !p[tipo]) return false;
  if (olhandoEssa) return false;
  if (tipo === "done" && p.minSeconds > 0 && duracaoMs != null && duracaoMs < p.minSeconds * 1000) return false;
  return true;
}

export const esperaVoce = (t: TipoAviso) => t === "permission" || t === "question";

/** Rajada: até 2 avisos saem separados; 3 ou mais viram um só, que abre a mais urgente (FR-009). */
export function agrupar(avisos: Aviso[]): Aviso[] {
  // Pedidos com botões nunca se juntam: cada um responde o seu (specs/010, FR-005).
  const pedidos = avisos.filter((a) => a.pedido);
  return [...pedidos, ...agruparComuns(avisos.filter((a) => !a.pedido))];
}

function agruparComuns(avisos: Aviso[]): Aviso[] {
  // O mesmo tipo na mesma sessão: fica só o último.
  const vistos = new Map<string, Aviso>();
  for (const a of avisos) vistos.set(`${a.localId}:${a.tipo}`, a);
  const lista = [...vistos.values()];
  if (lista.length <= 2) return lista;
  const esperando = lista.filter((a) => esperaVoce(a.tipo));
  const terminaram = lista.filter((a) => a.tipo === "done");
  const erros = lista.filter((a) => a.tipo === "error" || a.tipo === "connection");
  const partes: string[] = [];
  if (esperando.length) partes.push(esperando.length === 1 ? "1 sessão esperando você" : `${esperando.length} sessões esperando você`);
  if (terminaram.length) partes.push(terminaram.length === 1 ? "1 terminou" : `${terminaram.length} terminaram`);
  if (erros.length) partes.push(erros.length === 1 ? "1 com erro" : `${erros.length} com erro`);
  const primeira = esperando[0] ?? erros[0] ?? lista[0];
  const nomes = [...new Set(lista.map((a) => a.titulo.split(" · ")[1]?.split(" ")[0]).filter(Boolean))].slice(0, 4).join(", ");
  return [{
    tipo: primeira.tipo, localId: primeira.localId,
    titulo: `Koda · ${partes.join(" · ")}`,
    corpo: nomes ? `Projetos: ${nomes}. Clique para abrir a mais urgente.` : "Clique para abrir.",
  }];
}

/** Quantas sessões esperam a pessoa: decisão pendente ou resposta não lida (FR-011). */
export function pendencias(sessoes: { status: string; unread: boolean }[]): number {
  return sessoes.filter((s) => s.status === "waiting" || s.unread).length;
}

export const tituloJanela = (n: number) => (n > 0 ? `(${n}) Koda` : "Koda");
