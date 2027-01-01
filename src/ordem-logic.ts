// Ordem escolhida à mão para as sessões ativas (specs/025). Puro e testado.

type Ids = { localId: string; remoteId?: string };

/** O id do agente continua o mesmo quando a sessão volta do histórico. */
export const idDaOrdem = (s: Ids) => s.remoteId ?? s.localId;

export function lerOrdem(json: string | null): string[] {
  try {
    const v = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}

/** As que têm posição seguem a ordem guardada; as outras ficam no topo, como vieram. */
export function ordenar<S extends Ids>(lista: S[], ordem: string[]): S[] {
  const pos = (s: S) => {
    const i = s.remoteId ? ordem.indexOf(s.remoteId) : -1;
    return i >= 0 ? i : ordem.indexOf(s.localId);
  };
  return lista.map((s) => ({ s, p: pos(s) })).sort((a, b) => a.p - b.p).map((x) => x.s);
}

/** Tira o item de onde está e põe na posição `para` (contada sem ele). */
export function mover(ids: string[], id: string, para: number): string[] {
  const n = ids.filter((x) => x !== id);
  n.splice(Math.max(0, Math.min(para, n.length)), 0, id);
  return n;
}

/** Nova ordem de uma seção, sem perder a das outras. */
export function guardarOrdem(ordem: string[], secao: Ids[], max = 200): string[] {
  const fora = new Set(secao.flatMap((s) => [s.localId, s.remoteId]));
  return [...secao.map(idDaOrdem), ...ordem.filter((x) => !fora.has(x))].slice(0, max);
}
