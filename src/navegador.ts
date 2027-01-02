/**
 * Navegador integrado, opcional (specs/030): o que está instalado, o download e a ligação com a tela.
 * Regras em navegador-logic.ts; processos e arquivos em src-tauri/src/navegador.rs.
 */
import { useEffect, useSyncExternalStore } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type Info = { suportado: boolean; pronto: boolean; chromeDoSistema: string | null; chromeVersao: string | null; tamanho: number; perfis: number };
export type Progresso = { etapa: "motor" | "chrome" | "abrindo"; baixado: number; total: number | null };
type Estado = { info: Info | null; progresso: Progresso | null; baixando: boolean; erro: string };

let estado: Estado = { info: null, progresso: null, baixando: false, erro: "" };
const ouvintes = new Set<() => void>();
const mudar = (p: Partial<Estado>) => { estado = { ...estado, ...p }; ouvintes.forEach((f) => f()); };

export const atualizarInfo = () => invoke<Info>("navegador_info").then((info) => mudar({ info })).catch((e) => mudar({ erro: String(e) }));

let pediu = false;
export function useNavegador(): Estado {
  useEffect(() => { if (!pediu) { pediu = true; atualizarInfo(); } }, []);
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => estado);
}

export async function baixarNavegador() {
  if (estado.baixando) return;
  mudar({ baixando: true, erro: "", progresso: null });
  const parar = await listen<Progresso>("navegador-progresso", (e) => mudar({ progresso: e.payload }));
  try { await invoke("navegador_baixar"); }
  catch (e) { if (!/cancelado/i.test(String(e))) mudar({ erro: String(e) }); }
  parar();
  await atualizarInfo();
  mudar({ baixando: false, progresso: null });
}

export const cancelarDownload = () => invoke("navegador_cancelar");

export async function removerNavegador(logins: boolean) {
  mudar({ erro: "" });
  try { await invoke("navegador_remover", { logins }); } catch (e) { mudar({ erro: String(e) }); }
  await atualizarInfo();
}

/** Uma ligação por vez: abrir e fechar depressa não pode terminar fora de ordem. */
let vez: Promise<unknown> = Promise.resolve();
const emOrdem = <T>(f: () => Promise<T>): Promise<T> => {
  const r = vez.then(f, f);
  vez = r.catch(() => {});
  return r;
};

/** Mostra o navegador do projeto. Devolve como parar de mostrar (ele continua aberto). */
export function mostrar(pasta: string, tamanho: { largura: number; altura: number }, aoReceber: (m: any) => void, aoLigar: () => void, aoFalhar: (e: unknown) => void): () => void {
  let vivo = true, tela = 0;
  const soltar = () => invoke("navegador_fechar", { pasta, tela }).catch(() => {});
  emOrdem(async () => {
    if (!vivo) return;
    const canal = new Channel<string>();
    canal.onmessage = (t) => { if (vivo) aoReceber(JSON.parse(t)); };
    tela = await invoke<number>("navegador_abrir", { pasta, ...tamanho, canal });
    if (vivo) aoLigar(); else await soltar();
  }).catch((e) => { if (vivo) aoFalhar(e); });
  return () => { vivo = false; if (tela) soltar(); };
}

const filas = new Map<string, { msgs: object[]; fim: Promise<void> }>();
/** Um envio por vez, com tudo o que juntou enquanto isso: separados, poderiam chegar fora de ordem. */
export function enviar(pasta: string, msg: object) {
  const f = filas.get(pasta);
  if (f) { f.msgs.push(msg); return; }
  const nova = { msgs: [msg], fim: Promise.resolve() };
  filas.set(pasta, nova);
  nova.fim = (async () => {
    while (nova.msgs.length) await invoke("navegador_enviar", { pasta, msgs: nova.msgs.splice(0) }).catch(() => {});
    filas.delete(pasta);
  })();
}
/** Copiar e colar vão por outro caminho: esperam as teclas e cliques de antes chegarem à página. */
async function depoisDaFila(pasta: string) {
  await filas.get(pasta)?.fim;
  await new Promise((ok) => setTimeout(ok, 30));
}
export const ir = (pasta: string, acao: string, mais: { valor?: string; largura?: number; altura?: number } = {}) => invoke<void>("navegador_ir", { pasta, acao, ...mais });
export const colar = (pasta: string, valor: string) => depoisDaFila(pasta).then(() => ir(pasta, "texto", { valor }));
export const copiar = (pasta: string) => depoisDaFila(pasta).then(() => invoke<string>("navegador_copiar", { pasta }));
/** Fecha de verdade e libera a memória. Os logins ficam. */
export const fechar = (pasta: string) => emOrdem(() => invoke<void>("navegador_fechar", { pasta }));
export const apagarLogins = (pasta: string) => emOrdem(() => invoke<void>("navegador_apagar_logins", { pasta }));

const CHAVE = "koda.navegador.ultimo";
const ultimos = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? "{}"); } catch { return {}; } };
export const ultimoEndereco = (pasta: string): string | undefined => ultimos()[pasta];
export function guardarEndereco(pasta: string, url: string | null) {
  const u = ultimos();
  delete u[pasta]; // reescreve no fim: os 50 mais recentes ficam
  if (url) u[pasta] = url;
  localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(Object.entries(u).slice(-50))));
}
