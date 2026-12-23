// Nome e cor escolhidos para uma sessão (specs/013, História 5). Puro e testado.

export interface Marca { nome?: string; cor?: string }
export type Marcas = Record<string, Marca>;

export const CORES = ["#f26d6d", "#f5a14a", "#f2d24b", "#4ad18b", "#48c7d8", "#6c9cff", "#a98bfa", "#f27ab8"];

export function lerMarcas(json: string | null): Marcas {
  try {
    const v = JSON.parse(json ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

type Ids = { localId: string; remoteId?: string };
export const marcaDe = (m: Marcas, s: Ids): Marca | undefined => (s.remoteId ? m[s.remoteId] : undefined) ?? m[s.localId];

/** Grava para os dois ids: a sessão volta do histórico pelo id do agente. */
export function marcar(m: Marcas, s: Ids, marca: Marca): Marcas {
  const n = { ...m };
  const limpa: Marca = {};
  if (marca.nome?.trim()) limpa.nome = marca.nome.trim();
  if (marca.cor) limpa.cor = marca.cor;
  for (const id of [s.localId, s.remoteId]) {
    if (!id) continue;
    if (limpa.nome || limpa.cor) n[id] = limpa; else delete n[id];
  }
  return n;
}
