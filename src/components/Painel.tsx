import { emit } from "@tauri-apps/api/event";
import { useRodando } from "../rodando";
import { ROTULO, precisaDeVoce, type LinhaPainel } from "../painel-logic";
import { EngineBadge } from "./EngineBadge";
import "../settings"; // aplica as cores escolhidas nesta janela também
import "../App.css";

/** Janela flutuante: o que está rodando agora, com aprovação (specs/013, História 7). */
export function Painel() {
  const linhas = useRodando();
  const responder = (l: LinhaPainel, escolha: "allow" | "deny") =>
    emit("painel-responder", { id: l.id, requestId: l.pedido!.requestId, escolha });
  return (
    <div className="painel">
      {linhas.length === 0 && <div className="painel-vazio">Nada rodando.<br />Nada esperando você.</div>}
      {linhas.map((l) => (
        <div key={l.id} className={`painel-linha ${l.estado} ${l.cor ? "com-cor" : ""}`} style={l.cor ? ({ "--cor": l.cor } as React.CSSProperties) : undefined}>
          <button className="painel-topo" onClick={() => emit("painel-abrir", l.id)} title="Abrir no Koda">
            <EngineBadge engine={l.motor} size={18} />
            <span className="painel-texto"><b>{l.titulo}</b>{!l.pedido && <small>{l.fazendo}</small>}</span>
            <span className={`painel-tag ${precisaDeVoce(l) ? "voce" : ""}`}>{ROTULO[l.estado]}</span>
          </button>
          {l.pedido && (
            <>
              <pre className="painel-cmd">{l.fazendo}</pre>
              {l.pedido.risco && <small className="painel-risco">Arriscado ({l.pedido.risco}): abra no Koda para permitir.</small>}
              <div className="painel-botoes">
                {!l.pedido.risco && <button className="btn sm primary" onClick={() => responder(l, "allow")}>Permitir</button>}
                <button className="btn sm" onClick={() => responder(l, "deny")}>Negar</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
