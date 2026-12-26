import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useRodando } from "../rodando";
import { precisaDeVoce } from "../painel-logic";
import { KodaFace, type KodaEstado } from "./KodaFace";
import "../settings"; // aplica as cores escolhidas nesta janela também
import "../App.css";

/** O Koda solto na tela: o rosto mostra o que está acontecendo; arrastar move, clicar abre a telinha. */
export function Bolha() {
  const linhas = useRodando();
  const inicio = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    document.documentElement.classList.add("janela-bolha");
    const w = getCurrentWindow();
    let parar: (() => void) | undefined;
    w.onMoved(async ({ payload }) => {
      const p = payload.toLogical(await w.scaleFactor());
      localStorage.setItem("koda.bolha.pos", JSON.stringify({ x: p.x, y: p.y }));
    }).then((f) => (parar = f)).catch(() => {});
    return () => parar?.();
  }, []);
  const voce = linhas.filter(precisaDeVoce).length;
  const ativas = linhas.filter((l) => l.estado === "trabalhando").length;
  const paraVer = linhas.length - voce - ativas;
  const resumo = [voce && `${voce} esperando você`, ativas && `${ativas} trabalhando`, paraVer && `${paraVer} para ver`].filter(Boolean).join(" · ");
  const estado: KodaEstado = linhas.some((l) => l.estado === "erro") ? "erro" : voce ? "parado" : ativas ? "pensando" : paraVer ? "pronto" : "parado";
  return (
    <div
      className={`bolha ${voce ? "chamando" : ativas ? "trabalhando" : ""}`}
      title={`${resumo || "Nada rodando"}\nClique: ver · Arraste: mover · Botão direito: esconder`}
      onMouseDown={(e) => { if (e.button === 0) inicio.current = { x: e.screenX, y: e.screenY }; }}
      onMouseMove={(e) => {
        const i = inicio.current;
        if (!i || Math.abs(e.screenX - i.x) + Math.abs(e.screenY - i.y) < 5) return;
        inicio.current = null; // virou arrasto: não é clique
        getCurrentWindow().startDragging().catch(() => {});
      }}
      onMouseUp={() => { if (inicio.current) invoke("alternar_painel").catch(() => {}); inicio.current = null; }}
      onContextMenu={(e) => { e.preventDefault(); invoke("alternar_bolha", {}).catch(() => {}); }}
    >
      <span className="bolha-rosto"><KodaFace estado={estado} size={46} /></span>
      {linhas.length > 0 && <span className={`bolha-num ${voce ? "esperando" : ""}`}>{voce || linhas.length}</span>}
    </div>
  );
}
