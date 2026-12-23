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

/** Imagem maior que isto não vai para o disco: fica só na memória enquanto o Koda está aberto. */
const MAIOR_NO_DISCO = 200_000;
let espera: ReturnType<typeof setTimeout> | undefined;

function gravar() {
  clearTimeout(espera);
  espera = undefined;
  const leve = Object.fromEntries(Object.entries(todos()).map(([k, v]) =>
    [k, { ...v, anexos: v.anexos.filter((a) => (a.dados?.length ?? 0) <= MAIOR_NO_DISCO) }]));
  try { localStorage.setItem(KEY, JSON.stringify(leve)); } catch { /* sem espaço: só na memória */ }
}

export function guardarRascunho(id: string, r: Rascunho) {
  const t = todos();
  if (!r.texto && !r.anexos.length && !r.colados.length) delete t[id];
  else t[id] = r;
  // Grava quando a digitação para, não a cada tecla.
  clearTimeout(espera);
  espera = setTimeout(gravar, 400);
}

// Fechou o Koda antes da pausa: grava o que falta.
if (typeof window !== "undefined") window.addEventListener("beforeunload", () => { if (espera) gravar(); });
