import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useRodando } from "../rodando";
import "../settings"; // cor de destaque
import "../App.css";

/** O ícone do Koda solto na tela: arrastar move, clicar abre a telinha (specs/013). */
export function Bolha() {
  const linhas = useRodando();
  const inicio = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const w = getCurrentWindow();
    let parar: (() => void) | undefined;
    w.onMoved(async ({ payload }) => {
      const p = payload.toLogical(await w.scaleFactor());
      localStorage.setItem("koda.bolha.pos", JSON.stringify({ x: p.x, y: p.y }));
    }).then((f) => (parar = f)).catch(() => {});
    return () => parar?.();
  }, []);
  const esperando = linhas.some((l) => l.esperando);
  return (
    <div
      className="bolha" title={linhas.length ? `${linhas.length} rodando — clique para ver` : "Nada rodando. Arraste para mover."}
      onMouseDown={(e) => { if (e.button === 0) inicio.current = { x: e.screenX, y: e.screenY }; }}
      onMouseMove={(e) => {
        const i = inicio.current;
        if (!i || Math.abs(e.screenX - i.x) + Math.abs(e.screenY - i.y) < 5) return;
        inicio.current = null; // virou arrasto: não é clique
        getCurrentWindow().startDragging().catch(() => {});
      }}
      onMouseUp={() => { if (inicio.current) invoke("alternar_painel").catch(() => {}); inicio.current = null; }}
    >
      <img src="/koda.svg" alt="Koda" />
      {linhas.length > 0 && <span className={`bolha-num ${esperando ? "esperando" : ""}`}>{linhas.length}</span>}
    </div>
  );
}
