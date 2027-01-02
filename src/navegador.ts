/**
 * Navegador integrado (specs/032): a ligação com a página, que é uma webview do sistema por cima do painel.
 * Regras em navegador-logic.ts; a página em src-tauri/src/navegador.rs.
 */
import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Lugar } from "./navegador-logic";

const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

const PREF_LIGADO = "koda.navegador.ligado";
/** Aparece o globo nas conversas. Não há o que baixar: desligar só o tira da frente. */
export const navegadorLigado = () => localStorage.getItem(PREF_LIGADO) !== "0";
export const ligarNavegadorIntegrado = (v: boolean) => { localStorage.setItem(PREF_LIGADO, v ? "1" : "0"); avisar(); };
export const useNavegadorLigado = () => useSyncExternalStore(assinar, navegadorLigado);

/* ---------- o agente no navegador (specs/031) ---------- */

const PREF_AGENTES = "koda.navegador.agentes";
export const agentesLigados = () => localStorage.getItem(PREF_AGENTES) !== "0";
export const ligarAgentes = (v: boolean) => { localStorage.setItem(PREF_AGENTES, v ? "1" : "0"); avisar(); };
export const useAgentesLigados = () => useSyncExternalStore(assinar, agentesLigados);

const acessos = new Map<string, { url: string; segredo: string }>();
/** Antes de o agente subir: dá a ele as ferramentas do navegador, se a pessoa deixou. */
export async function prepararAgente(localId: string, pasta: string): Promise<void> {
  acessos.delete(localId);
  if (!navegadorLigado() || !agentesLigados()) return;
  const r = await invoke<[string, string]>("navegador_agente_ligar", { localId, pasta }).catch(() => null);
  if (r) acessos.set(localId, { url: r[0], segredo: r[1] });
}
export const acessoDe = (localId: string) => acessos.get(localId);

export type Uso = { localId: string; quem: string; acao: string };
/** Quem está usando o navegador de cada projeto, e onde a pessoa assumiu. */
let usos: { uso: Record<string, Uso>; controle: Record<string, boolean> } = { uso: {}, controle: {} };
const mudarUso = (n: typeof usos) => { usos = n; avisar(); };
export const useUsoDoNavegador = () => useSyncExternalStore(assinar, () => usos);

export const agenteUsando = (pasta: string, u: Uso) => mudarUso({ ...usos, uso: { ...usos.uso, [pasta]: u } });
/** O turno acabou: o navegador volta a ser só da pessoa. */
export function agenteParou(localId: string) {
  if (!acessos.has(localId)) return;
  const pastas = Object.keys(usos.uso).filter((p) => usos.uso[p].localId === localId);
  invoke("navegador_agente_parou", { localId }).catch(() => {});
  if (!pastas.length) return;
  const uso = { ...usos.uso }, controle = { ...usos.controle };
  for (const p of pastas) { delete uso[p]; delete controle[p]; }
  mudarUso({ uso, controle });
}
export async function controlar(pasta: string, pessoa: boolean) {
  await invoke("navegador_controle", { pasta, pessoa });
  mudarUso({ ...usos, controle: { ...usos.controle, [pasta]: pessoa } });
}
export const decidirSite = (pedido: string, escolha: "allow" | "always" | "deny") =>
  invoke<void>("navegador_agente_decidir", { pedido, permitir: escolha !== "deny", sempre: escolha === "always" });

/** Uma ligação por vez: abrir e fechar depressa não pode terminar fora de ordem. */
let vez: Promise<unknown> = Promise.resolve();
const emOrdem = <T>(f: () => Promise<T>): Promise<T> => {
  const r = vez.then(f, f);
  vez = r.catch(() => {});
  return r;
};

export type Aba = { id: string; titulo: string; url: string; carregando: boolean; ativa: boolean };

/** Mostra a página do projeto em `lugar`. Devolve como movê-la (`null` esconde) e como soltá-la. */
export function mostrar(pasta: string, lugar: Lugar, inicial: string | undefined, aoPerder: () => void, aoFalhar: (e: unknown) => void) {
  let vivo = true, tela = 0, pedido: Lugar | null | undefined;
  /** Um envio por vez, só com o lugar mais novo: arrastar a divisória muda dezenas de vezes por segundo. */
  const levar = () => emOrdem(async () => {
    if (pedido === undefined || !tela) return;
    const l = pedido;
    pedido = undefined;
    const minha = await invoke<boolean>("navegador_posicionar", { pasta, tela, lugar: l });
    if (!minha && vivo) { vivo = false; aoPerder(); }
  }).catch(() => {});
  emOrdem(async () => {
    if (vivo) tela = await invoke<number>("navegador_mostrar", { pasta, lugar, inicial: inicial ?? null });
  }).then(levar, (e) => { if (vivo) aoFalhar(e); });
  return {
    mover: (l: Lugar | null) => { if (!vivo) return; pedido = l; levar(); },
    soltar: () => { vivo = false; pedido = null; levar(); },
  };
}

export const ir = (pasta: string, acao: string, valor?: string) => invoke<void>("navegador_ir", { pasta, acao, valor: valor ?? null });
export const abasDe = (pasta: string) => invoke<Aba[]>("navegador_abas", { pasta });
/** A página ignora o mouse e o teclado da pessoa enquanto o agente usa. */
export const travar = (pasta: string, sim: boolean) => invoke<void>("navegador_travar", { pasta, sim }).catch(() => {});
/** Fecha de verdade e libera a memória. Os logins ficam. */
export const fechar = (pasta: string) => emOrdem(() => invoke<void>("navegador_fechar", { pasta }));
/** Logins, dados e os sites liberados para os agentes. */
export const apagarLogins = (pasta: string) => emOrdem(async () => {
  await invoke("navegador_apagar_logins", { pasta });
  await invoke("navegador_esquecer_sites", { pasta });
});

const CHAVE = "koda.navegador.ultimo";
const ultimos = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? "{}"); } catch { return {}; } };
export const ultimoEndereco = (pasta: string): string | undefined => ultimos()[pasta];
export function guardarEndereco(pasta: string, url: string | null) {
  const u = ultimos();
  delete u[pasta]; // reescreve no fim: os 50 mais recentes ficam
  if (url) u[pasta] = url;
  localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(Object.entries(u).slice(-50))));
}
