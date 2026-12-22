/**
 * Tokens e custo (specs/008): guardar o gasto de cada sessão e o registro diário no computador.
 * Regras puras em gasto-logic.ts.
 */
import type { Session } from "./types";
import { podar, registrar, type Gasto, type Registro } from "./gasto-logic";

const GASTOS = "koda.gastos";
const REGISTRO = "koda.registro";

function ler<T>(k: string, padrao: T): T {
  try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? padrao; } catch { return padrao; }
}

/** A sessão é achada pelo id do agente (o mesmo depois de reabrir o app) ou pelo id local. */
export const chaveGasto = (s: Pick<Session, "remoteId" | "localId">) => s.remoteId ?? s.localId;

export function gastoGuardado(s: Pick<Session, "remoteId" | "localId">): Gasto | undefined {
  const m = ler<Record<string, Gasto>>(GASTOS, {});
  return m[chaveGasto(s)] ?? m[s.localId];
}

export function lerRegistro(): Registro {
  return ler<Registro>(REGISTRO, {});
}

/** Guarda o gasto novo da sessão e soma a diferença no registro do dia. */
export function guardarGasto(s: Session, antes: Gasto | undefined, projeto: string) {
  if (!s.gasto) return;
  const m = ler<Record<string, Gasto>>(GASTOS, {});
  m[chaveGasto(s)] = s.gasto;
  if (s.remoteId && s.remoteId !== s.localId) delete m[s.localId];
  localStorage.setItem(GASTOS, JSON.stringify(m));
  const reg = registrar(lerRegistro(), antes, s.gasto, { agente: s.engine, projeto, sessao: chaveGasto(s), agora: Date.now() });
  localStorage.setItem(REGISTRO, JSON.stringify(podar(reg)));
  window.dispatchEvent(new Event("koda-gasto"));
}
