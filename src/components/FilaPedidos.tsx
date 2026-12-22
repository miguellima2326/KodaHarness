import { useEffect, useRef, useState } from "react";
import { ShieldAlert, ChevronDown, ChevronRight, Check, CheckCheck, X, AlertTriangle } from "lucide-react";
import type { EngineId } from "../types";
import { EngineBadge } from "./EngineBadge";
import { comandoDe, type PedidoPendente } from "../aprovar-logic";
import { descreverPermissao } from "../notify-logic";

/** Pedidos esperando em todas as sessões, respondidos sem entrar em cada uma (specs/010, História 3). */
export function FilaPedidos({ pedidos, onResponder, onAbrir }: {
  pedidos: PedidoPendente[];
  onResponder: (p: PedidoPendente, escolha: "allow" | "always" | "deny") => void;
  onAbrir: (localId: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  // Ctrl+Shift+P abre a fila com o foco no primeiro pedido (Enter responde).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p" && pedidos.length) {
        e.preventDefault();
        setAberta(true);
        // Foco no primeiro pedido não arriscado: Enter nunca aprova um pedido perigoso.
        setTimeout(() => lista.current?.querySelector<HTMLButtonElement>(".fila-item:not(.risco) .fila-acoes button")?.focus(), 30);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [pedidos.length]);
  if (!pedidos.length) return null;
  const n = pedidos.length;
  return (
    <div className={`fila ${aberta ? "aberta" : ""}`}>
      <button className="fila-head" onClick={() => setAberta(!aberta)} title="Responder sem entrar em cada sessão (Ctrl+Shift+P)">
        <ShieldAlert size={14} />
        <span>{n === 1 ? "1 pedido esperando" : `${n} pedidos esperando`}</span>
        {aberta ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {aberta && (
        <div className="fila-lista" ref={lista}>
          {pedidos.map((p) => {
            const cmd = comandoDe(p.input);
            const desc = descreverPermissao(p.tool, p.input);
            return (
              <div key={p.localId + p.requestId} className={`fila-item ${p.risco ? "risco" : ""}`}>
                <button className="fila-sessao" onClick={() => onAbrir(p.localId)} title="Abrir a sessão">
                  <EngineBadge engine={p.engine as EngineId} size={12} /> <span>{p.sessao}</span>
                </button>
                {cmd ? <code className="fila-cmd" title={cmd}>{cmd}</code> : <div className="fila-desc">{desc[0].toUpperCase() + desc.slice(1)}</div>}
                {p.risco && <div className="fila-risco"><AlertTriangle size={11} /> Arriscado: {p.risco}</div>}
                <div className="fila-acoes">
                  <button className={`btn sm ${p.risco ? "" : "primary"}`} onClick={() => onResponder(p, "allow")} title={p.risco ? "Confira o comando inteiro antes" : undefined}><Check size={12} /> Permitir</button>
                  {p.canAlways && !p.risco && <button className="btn sm" onClick={() => onResponder(p, "always")} title="Permitir sempre nesta sessão"><CheckCheck size={12} /> Sempre</button>}
                  <button className="btn sm danger" onClick={() => onResponder(p, "deny")}><X size={12} /> Negar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
