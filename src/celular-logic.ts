// Koda no celular (specs/017): o que vai para a página e o que ela pode pedir. Puro e testado.
import { comandoDe, riscoDoPedido } from "./aprovar-logic.ts";
import { ehPerguntaComOpcoes, lerPerguntas } from "./pergunta-logic.ts";
import { raizDoProjeto } from "./projeto-logic.ts";
import { organizar, type OpcoesLista } from "./sidebar-logic.ts";
import type { Item } from "./types.ts";

export const MAX_SESSOES = 40;
export const MAX_ITENS = 100;
export const MAX_TEXTO = 6000;
/** Pedido maior que isto não pode ser aprovado pelo celular: não dá para ver inteiro. */
export const MAX_DETALHE = 20000;
export const MAX_MENSAGEM = 20000;

export type SessaoCel = {
  localId: string; title: string; engine: string; cwd: string; status: string; live: boolean; updatedMs: number;
  items: Item[]; streaming: string;
  model?: string; fila?: { id: string; mostrado: string }[];
  cor?: string; nova?: boolean; sugestao?: string; commands?: { name: string; description?: string }[];
};

/** Modo que aprova tudo sozinho: no celular a sessão fica só para ler e interromper. */
export const semTravas = (modo: string, opcoes: { id: string; tone?: string }[]) =>
  opcoes.find((o) => o.id === modo)?.tone === "danger" || /bypass|yolo|full.?access|danger/i.test(modo);

const cortar = (t: string, n = MAX_TEXTO) => (t.length > n ? `${t.slice(0, n)}…` : t);

const MAX_PROJETOS = 30;
const MAX_POR_PROJETO = 15;

export type Extras = { agente: (s: SessaoCel) => string; bloqueada: (s: SessaoCel) => boolean };

export function linhaDoCelular(s: SessaoCel, x: Extras) {
  return {
    id: s.localId, titulo: s.title, motor: s.engine, agente: x.agente(s), status: s.status, bloqueada: x.bloqueada(s),
    quando: s.updatedMs, cor: s.cor, worktree: raizDoProjeto(s.cwd) !== s.cwd,
    pasta: nomeDaPasta(s.cwd),
  };
}

const nomeDaPasta = (cwd: string) => cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd;

/** A mesma organização da barra lateral do PC: ativas, e projetos com as sessões recentes. */
export function listaDoCelular(sessoes: SessaoCel[], o: Omit<OpcoesLista, "busca" | "agente" | "mostrarAntigas">, x: Extras) {
  const l = organizar(sessoes, { ...o, busca: "", agente: "all", mostrarAntigas: false });
  return {
    ativas: l.ativas.slice(0, MAX_SESSOES).map((s) => linhaDoCelular(s, x)),
    projetos: l.grupos.slice(0, MAX_PROJETOS).map((g) => ({
      chave: g.cwd, nome: nomeDaPasta(g.cwd), fixado: g.fixado,
      sessoes: g.sessoes.slice(0, MAX_POR_PROJETO).map((s) => linhaDoCelular(s, x)),
    })),
    antigas: l.antigas,
  };
}

function pedido(i: Extract<Item, { kind: "permission" }>, pasta: string) {
  const perguntas = ehPerguntaComOpcoes(i.toolName) ? lerPerguntas(i.input) : undefined;
  const detalhe = perguntas ? "" : comandoDe(i.input) || JSON.stringify(i.input ?? {}, null, 2);
  return {
    tipo: "pedido" as const, pedido: i.requestId, ferramenta: i.toolName, perguntas,
    detalhe: detalhe.slice(0, MAX_DETALHE), cortado: detalhe.length > MAX_DETALHE,
    risco: perguntas ? null : riscoDoPedido(i.toolName, i.input, pasta),
    resolvido: i.resolved,
  };
}

export type ModeloCel = { id: string; label: string };

export function conversaDoCelular(s: SessaoCel, pasta: string, modelos: ModeloCel[] = []) {
  const inicio = Math.max(0, s.items.length - MAX_ITENS);
  const itens = s.items.flatMap((i, n): ({ tipo: "pedido" } & ReturnType<typeof pedido> | { tipo: Exclude<Item["kind"], "permission">; texto: string })[] => {
    // Pedido em aberto aparece mesmo que seja antigo.
    if (i.kind === "permission") return n >= inicio || !i.resolved ? [pedido(i, pasta)] : [];
    if (n < inicio || i.kind === "thinking") return [];
    if (i.kind === "tool") {
      const alvo = comandoDe(i.input) || String(i.input?.file_path ?? i.input?.path ?? "");
      return [{ tipo: "tool" as const, texto: cortar(`${i.isError ? "✗" : "•"} ${i.name} ${alvo}`.trim(), 200) }];
    }
    return [{ tipo: i.kind, texto: cortar(i.text) }];
  });
  if (s.streaming) itens.push({ tipo: "text", texto: cortar(s.streaming) });
  return {
    itens,
    fila: (s.fila ?? []).map((m) => ({ id: m.id, texto: cortar(m.mostrado, 300) })),
    modelo: s.model, modelos: modelos.map((m) => ({ id: m.id, label: m.label })),
    sugestao: s.status === "idle" && s.sugestao ? cortar(s.sugestao, 300) : undefined,
    comandos: (s.commands ?? []).slice(0, 200).map((c) => ({ nome: c.name, descricao: cortar(c.description ?? "", 90) })),
  };
}

export type Comando =
  | { tipo: "enviar"; texto: string }
  | { tipo: "responder"; pedido: string; escolha: "allow" | "deny"; respostas?: Record<string, string> }
  | { tipo: "interromper" }
  | { tipo: "modelo"; valor: string }
  | { tipo: "tirar_fila"; msg: string };

/** Confere o que o celular pediu contra o estado de agora. Devolve o comando limpo ou o motivo. */
export function validar(c: any, s: SessaoCel | undefined, bloqueada: boolean, pasta: string, modelos: ModeloCel[] = []): { erro: string } | { ok: Comando } {
  if (!s) return { erro: "Essa sessão não existe mais." };
  if (c?.tipo === "interromper") return { ok: { tipo: "interromper" } };
  if (bloqueada) return { erro: "Sessão em modo Sem travas: faça isso no PC." };
  if (c?.tipo === "tirar_fila") {
    return s.fila?.some((m) => m.id === c.msg) ? { ok: { tipo: "tirar_fila", msg: c.msg } } : { erro: "Essa mensagem já saiu da fila." };
  }
  if (c?.tipo === "modelo") {
    if (s.status !== "idle") return { erro: "Espere o agente terminar para trocar o modelo." };
    return modelos.some((m) => m.id === c.valor) ? { ok: { tipo: "modelo", valor: c.valor } } : { erro: "Modelo indisponível." };
  }
  if (c?.tipo === "enviar") {
    const texto = typeof c.texto === "string" ? c.texto.trim() : "";
    if (!texto) return { erro: "Mensagem vazia." };
    return texto.length > MAX_MENSAGEM ? { erro: "Mensagem grande demais." } : { ok: { tipo: "enviar", texto } };
  }
  if (c?.tipo !== "responder" || (c.escolha !== "allow" && c.escolha !== "deny")) return { erro: "Comando não permitido." };
  const i = s.items.find((x) => x.kind === "permission" && x.requestId === c.pedido);
  if (i?.kind !== "permission" || i.resolved) return { erro: "Esse pedido já foi respondido." };
  const ok = { tipo: "responder" as const, pedido: i.requestId, escolha: c.escolha as "allow" | "deny" };
  if (c.escolha === "deny") return { ok };
  const p = pedido(i, pasta);
  if (p.cortado) return { erro: "Pedido grande demais: aprove no PC." };
  if (!p.perguntas) return { ok };
  const respostas: Record<string, string> = {};
  for (const q of p.perguntas) {
    const r = c.respostas?.[q.question];
    if (typeof r !== "string" || !r.trim()) return { erro: "Responda todas as perguntas." };
    respostas[q.question] = r.slice(0, 2000);
  }
  return { ok: { ...ok, respostas } };
}
