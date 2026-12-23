// Ícone flutuante e telinha "o que está rodando" (specs/013, História 7).
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import type { LinhaPainel } from "./painel-logic";

export const bolhaLigada = () => localStorage.getItem("koda.bolha") === "1";

/** Posição onde a pessoa deixou o ícone da última vez. */
export function mostrarBolha(ligar: boolean) {
  let pos: { x?: number; y?: number } = {};
  try { pos = JSON.parse(localStorage.getItem("koda.bolha.pos") ?? "{}"); } catch { /* sem posição */ }
  return invoke("bolha", { ligar, x: pos.x, y: pos.y });
}

export function alternarBolha() {
  const ligar = !bolhaLigada();
  localStorage.setItem("koda.bolha", ligar ? "1" : "0");
  return mostrarBolha(ligar);
}

/** O que o app principal diz que está rodando (para as janelas flutuantes). */
export function useRodando() {
  const [linhas, setLinhas] = useState<LinhaPainel[]>([]);
  useEffect(() => {
    let vivo = true;
    let parar: (() => void) | undefined;
    listen<LinhaPainel[]>("painel-estado", (e) => setLinhas(e.payload)).then((f) => {
      if (!vivo) return f();
      parar = f;
      emit("painel-pronto").catch(() => {});
    });
    return () => { vivo = false; parar?.(); };
  }, []);
  return linhas;
}
