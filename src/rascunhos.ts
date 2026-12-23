// Rascunho de cada sessão: o que foi digitado não se perde ao trocar de tela (specs/013).
import type { Rascunho } from "./envio-logic";

const KEY = "koda.rascunhos";
const vazio = (): Rascunho => ({ texto: "", colados: [], anexos: [] });

let memoria: Record<string, Rascunho>;
function todos() {
  if (!memoria) {
    try { memoria = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { memoria = {}; }
  }
  return memoria;
}

export const temRascunho = (id: string) => id in todos();
export const lerRascunho = (id: string): Rascunho => todos()[id] ?? vazio();

export function guardarRascunho(id: string, r: Rascunho) {
  const t = todos();
  if (!r.texto && !r.anexos.length && !r.colados.length) delete t[id];
  else t[id] = r;
  try { localStorage.setItem(KEY, JSON.stringify(t)); }
  catch {
    // Imagens grandes não cabem no armazenamento: guarda sem elas (seguem na memória).
    const leve = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v, anexos: v.anexos.filter((a) => !a.dados) }]));
    try { localStorage.setItem(KEY, JSON.stringify(leve)); } catch { /* sem espaço: só na memória */ }
  }
}
