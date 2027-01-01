import { raizDoProjeto } from "./projeto-logic.ts";
import { separar } from "./remote-logic.ts";

/**
 * Organização da barra lateral: ativas, projetos recentes, fixados e escondidos.
 * Ver specs/005-barra-lateral-limpa. Puro (testado direto no Node).
 */

export type SessaoLista = { localId: string; cwd: string; title: string; engine: string; updatedMs: number; live: boolean; status: string; nova?: boolean };

export type OpcoesLista = {
  busca: string;
  /** Filtro de agente ("all" = todos). */
  agente: string;
  agora: number;
  /** Só sessões dos últimos N dias (0 = todas). */
  dias: number;
  mostrarAntigas: boolean;
  fixados: string[];
  escondidos: string[];
  /** Projetos criados pelo Koda: aparecem mesmo sem sessão (specs/014). */
  projetos?: string[];
};

export type Grupo<S> = { cwd: string; sessoes: S[]; fixado: boolean };

export type Lista<S> = {
  ativas: S[];
  grupos: Grupo<S>[];
  /** Sessões fora do período que "Ver mais antigas" mostraria. */
  antigas: number;
  /** Projetos escondidos que têm sessões (fora da busca). */
  escondidos: number;
};

/** Rodando, ou recém-criada e ainda sem a primeira mensagem (para não sumir dentro do projeto). */
export const ativa = (s: { live: boolean; status: string; nova?: boolean }) => !!s.nova || s.live || s.status !== "idle";

export function organizar<S extends SessaoLista>(sessoes: S[], o: OpcoesLista): Lista<S> {
  const q = o.busca.trim().toLowerCase();
  const buscando = q.length > 0;
  const fix = new Set(o.fixados);
  const esc = new Set(o.escondidos);
  const limite = o.dias > 0 ? o.agora - o.dias * 86_400_000 : -Infinity;

  const filtradas = sessoes.filter(
    (s) => (o.agente === "all" || s.engine === o.agente) && (!buscando || s.title.toLowerCase().includes(q) || s.cwd.toLowerCase().includes(q)),
  );
  const ativas = filtradas.filter(ativa);

  const mapa = new Map<string, S[]>();
  let antigas = 0;
  const escondidosComSessao = new Set<string>();
  for (const s of filtradas) {
    if (ativa(s)) continue;
    const raiz = raizDoProjeto(s.cwd);
    if (!buscando && esc.has(raiz)) { escondidosComSessao.add(raiz); continue; }
    const recente = s.updatedMs >= limite;
    if (!buscando && !recente && !fix.has(raiz) && !o.mostrarAntigas) { antigas++; continue; }
    if (!mapa.has(raiz)) mapa.set(raiz, []);
    mapa.get(raiz)!.push(s);
  }
  for (const p of o.projetos ?? []) {
    if (o.agente !== "all" || mapa.has(p) || (buscando ? !p.toLowerCase().includes(q) : esc.has(p))) continue;
    mapa.set(p, []);
  }
  for (const l of mapa.values()) l.sort((a, b) => b.updatedMs - a.updatedMs);
  const grupos = [...mapa.entries()]
    .map(([cwd, l]) => ({ cwd, sessoes: l, fixado: fix.has(cwd) }))
    .sort((a, b) => Number(b.fixado) - Number(a.fixado) || (b.sessoes[0]?.updatedMs ?? Infinity) - (a.sessoes[0]?.updatedMs ?? Infinity) || 0);
  return { ativas, grupos, antigas, escondidos: escondidosComSessao.size };
}

/**
 * Projeto que abre sozinho por causa da sessão selecionada. Só quando ela está dentro dele
 * (ativa aparece em "Ativas"), e não se o usuário o recolheu com ela selecionada.
 */
export function projetoDaSelecionada(s: SessaoLista | undefined, recolhidoEm?: string): string | undefined {
  return s && !ativa(s) && s.localId !== recolhidoEm ? raizDoProjeto(s.cwd) : undefined;
}

/** Grupo aberto? O padrão é fechado; buscar abre tudo; o projeto da sessão selecionada abre sozinho. */
export function grupoAberto(cwd: string, abertos: Set<string>, buscando: boolean, cwdSelecionada?: string): boolean {
  return buscando || abertos.has(cwd) || cwd === cwdSelecionada;
}

/** Liga/desliga um item numa lista sem repetir. */
export function alternar(lista: string[], item: string, ligar?: boolean): string[] {
  const tem = lista.includes(item);
  const quer = ligar ?? !tem;
  if (quer === tem) return lista;
  return quer ? [...lista, item] : lista.filter((x) => x !== item);
}

/** Seção da barra (specs/024): este computador (sem `maquina`) ou uma máquina por SSH. */
export type Lugar<S> = { maquina?: string; ativas: S[]; grupos: Grupo<S>[] };

/**
 * Divide a lista por lugar: este computador, as máquinas na ordem do cadastro e, por fim, as já removidas que
 * ainda têm algo. Máquina sem sessão aparece (dá acesso ao terminal), menos na busca.
 */
export function separarPorLugar<S extends { cwd: string }>(
  lista: { ativas: S[]; grupos: Grupo<S>[] }, maquinas: string[], buscando: boolean, comTerminal: string[] = [],
): Lugar<S>[] {
  const mapa = new Map<string, Lugar<S>>([["", { ativas: [], grupos: [] }]]);
  const lugar = (id = "") => {
    if (!mapa.has(id)) mapa.set(id, { maquina: id, ativas: [], grupos: [] });
    return mapa.get(id)!;
  };
  for (const id of [...maquinas, ...comTerminal]) lugar(id);
  for (const s of lista.ativas) lugar(separar(s.cwd).machineId).ativas.push(s);
  for (const g of lista.grupos) lugar(separar(g.cwd).machineId).grupos.push(g);
  return [...mapa.values()].filter((l) => !buscando || l.ativas.length > 0 || l.grupos.length > 0);
}

/** Menor número livre, para "Terminal 1", "Terminal 2"… */
export function proximoNumero(usados: number[]): number {
  let n = 1;
  while (usados.includes(n)) n++;
  return n;
}

/** Quantas sessões um projeto mostra ao abrir, e quantas entram a cada "ver mais" (specs/029). */
export const POR_PROJETO = 5;
export const MAIS_POR_VEZ = 15;

/** As mais recentes até `limite`. A sessão aberta aparece sempre, mesmo que seja mais antiga. */
export function cortarLista<S extends { localId: string }>(sessoes: S[], limite: number, selecionada?: string): { linhas: S[]; resto: number } {
  // Um "ver mais" para uma só linha ocuparia o lugar dela.
  const n = sessoes.length - limite <= 1 ? sessoes.length : limite;
  const linhas = sessoes.filter((s, i) => i < n || s.localId === selecionada);
  return { linhas, resto: sessoes.length - linhas.length };
}

/** Faixa de tempo da sessão, pelo calendário (ontem é ontem, não "há 24 h"). */
export function faixaDeTempo(ms: number, agora: number): string {
  const meiaNoite = new Date(agora);
  meiaNoite.setHours(0, 0, 0, 0);
  const dia = new Date(ms);
  dia.setHours(0, 0, 0, 0);
  const dias = Math.round((meiaNoite.getTime() - dia.getTime()) / 86_400_000);
  return dias <= 0 ? "Hoje" : dias === 1 ? "Ontem" : dias < 7 ? "Últimos 7 dias" : dias < 30 ? "Últimos 30 dias" : "Mais antigas";
}
