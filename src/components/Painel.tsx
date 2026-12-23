import { emit } from "@tauri-apps/api/event";
import { useRodando } from "../rodando";
import { ROTULO, precisaDeVoce } from "../painel-logic";
import { EngineBadge } from "./EngineBadge";
import "../settings"; // aplica a cor de destaque nesta janela também
import "../App.css";

/** Janela flutuante: o que está rodando agora (specs/013, História 7). */
export function Painel() {
  const linhas = useRodando();
  return (
    <div className="painel">
      {linhas.length === 0 && <div className="painel-vazio">Nada rodando.<br />Nada esperando você.</div>}
      {linhas.map((l) => (
        <button key={l.id} className={`painel-linha ${l.estado} ${l.cor ? "com-cor" : ""}`} style={l.cor ? ({ "--cor": l.cor } as React.CSSProperties) : undefined}
          onClick={() => emit("painel-abrir", l.id)} title="Abrir no Koda">
          <EngineBadge engine={l.motor} size={15} />
          <span className="painel-texto"><b>{l.titulo}</b><small>{l.fazendo}</small></span>
          <span className={`painel-tag ${precisaDeVoce(l) ? "voce" : ""}`}>{ROTULO[l.estado]}</span>
        </button>
      ))}
    </div>
  );
}
