// Onde fica cada área conforme a largura da janela (specs/022). Puro e testado.
import type { Tecla } from "./atalho-logic";

const BARRA = 290;
/** A conversa nunca fica com menos que isto por causa de algo ao lado (FR-002). */
const CONVERSA = 420;
const ALTERACOES = 360;
/** Abaixo disto, o cabeçalho da conversa guarda parte dos botões no menu "⋯". */
const CABECALHO = 720;

export type Janela = { largura: number; recolhida: boolean; gaveta: boolean };
export type Arranjo = {
  barra: "lado" | "fora" | "gaveta";
  alteracoes: "lado" | "cima";
  compacto: boolean;
};

const larga = (j: Janela) => j.largura >= BARRA + CONVERSA;

export function arranjo(j: Janela): Arranjo {
  const lado = larga(j) && !j.recolhida;
  const area = j.largura - (lado ? BARRA : 0);
  return {
    barra: lado ? "lado" : j.gaveta ? "gaveta" : "fora",
    alteracoes: area >= CONVERSA + ALTERACOES ? "lado" : "cima",
    compacto: area < CABECALHO,
  };
}

/** Botão ou Ctrl+B: a preferência só vale, e só muda, em janela larga (FR-003). */
export function alternar(j: Janela): Pick<Janela, "recolhida" | "gaveta"> {
  if (j.gaveta) return { recolhida: j.recolhida, gaveta: false };
  return larga(j) ? { recolhida: !j.recolhida, gaveta: false } : { recolhida: j.recolhida, gaveta: true };
}

export function ehAtalhoDaBarra(e: Tecla, onde: { mac: boolean; terminal: boolean }): boolean {
  if (e.key.toLowerCase() !== "b" || e.altKey || e.shiftKey) return false;
  return onde.mac ? !!e.metaKey && !e.ctrlKey : !!e.ctrlKey && !e.metaKey && !onde.terminal;
}

/** O que o Esc fecha; null deixa a tecla para quem está com o foco. */
export function escFecha(t: { lista: boolean; gaveta: boolean; cima: boolean; campo: boolean; terminal: boolean }): "gaveta" | "campo" | "alteracoes" | null {
  if (t.lista || t.terminal) return null;
  if (t.gaveta) return "gaveta";
  if (!t.cima) return null;
  return t.campo ? "campo" : "alteracoes";
}

/** `ligado` é a preferência ao lado da conversa; `porCima` vale só enquanto a janela está estreita. */
export type Painel = { ligado: boolean; porCima: boolean };
export function painelAoMudar(para: Arranjo["alteracoes"], p: Painel): Painel {
  return para === "cima" ? { ...p, porCima: p.ligado } : { ligado: p.ligado || p.porCima, porCima: false };
}

export function rotuloDaBarra(esperando: number, atualizacao: boolean, mac: boolean): string {
  return [
    `Mostrar a barra lateral (${mac ? "Cmd" : "Ctrl"}+B)`,
    esperando > 0 && (esperando === 1 ? "1 sessão esperando você" : `${esperando} sessões esperando você`),
    atualizacao && "atualização do Koda",
  ].filter(Boolean).join(" · ");
}
