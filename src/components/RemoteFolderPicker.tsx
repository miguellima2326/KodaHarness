import { useEffect, useState } from "react";
import { ArrowUp, Folder, X, Loader2, AlertCircle, Server } from "lucide-react";
import { listarPastas, type Maquina } from "../remote";

/** Navegador de pastas da máquina remota (specs/002, FR-006). */
export function RemoteFolderPicker({ m, inicio, onPick, onClose }: {
  m: Maquina;
  inicio: string;
  onPick: (path: string) => void;
  onClose: () => void;
}) {
  const [atual, setAtual] = useState(inicio || m.home || "/");
  const [digitado, setDigitado] = useState(atual);
  const [pastas, setPastas] = useState<string[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    setPastas(null);
    setErro("");
    setDigitado(atual);
    listarPastas(m, atual)
      .then((p) => vivo && setPastas(p))
      .catch((e) => { if (vivo) { setErro(String(e).replace(/^Error: /, "")); setPastas([]); } });
    return () => { vivo = false; };
  }, [m, atual]);

  const pai = atual === "/" ? null : atual.replace(/\/[^/]+\/?$/, "") || "/";
  const entrar = (nome: string) => setAtual(`${atual === "/" ? "" : atual}/${nome}`);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal rfp">
        <div className="modal-head">
          <h2><Server size={16} /> Pasta em {m.name}</h2>
          <button className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="rfp-bar">
          <button className="icon-btn" disabled={!pai} onClick={() => pai && setAtual(pai)} title="Pasta de cima"><ArrowUp size={15} /></button>
          <input className="input" value={digitado} spellCheck={false}
            onChange={(e) => setDigitado(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && digitado.startsWith("/")) setAtual(digitado.replace(/(.)\/+$/, "$1")); }} />
        </div>
        <div className="rfp-list">
          {pastas === null && <div className="rfp-empty"><Loader2 size={14} className="spin" /> Lendo…</div>}
          {erro && <div className="notice error"><AlertCircle size={13} /> {erro}</div>}
          {pastas?.length === 0 && !erro && <div className="rfp-empty">Sem subpastas.</div>}
          {pastas?.map((p) => (
            <button key={p} className="rfp-item" onDoubleClick={() => entrar(p)} onClick={() => entrar(p)}>
              <Folder size={14} /> {p}
            </button>
          ))}
        </div>
        <div className="modal-foot">
          <span className="rfp-path"><code>{atual}</code></span>
          <button className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={!!erro} onClick={() => onPick(atual)}>Usar esta pasta</button>
        </div>
      </div>
    </div>
  );
}
