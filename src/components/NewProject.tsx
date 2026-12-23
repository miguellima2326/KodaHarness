import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { AlertCircle, FolderOpen, X } from "lucide-react";
import { criarProjeto } from "../git";
import { juntarPasta, nomeInvalido } from "../projeto-logic";

/** "Novo projeto" (specs/014): cria a pasta já como repositório git. */
export function NewProject({ pai: paiInicial, onCriado, onClose }: {
  pai: string;
  onCriado: (pasta: string, aviso?: string) => void;
  onClose: () => void;
}) {
  const [nome, setNome] = useState("");
  const [pai, setPai] = useState(paiInicial);
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const invalido = nomeInvalido(nome);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const criar = async () => {
    if (invalido || !pai || criando) return;
    setCriando(true);
    setErro("");
    const r = await criarProjeto(pai, nome.trim()).catch((e) => ({ ok: false as const, error: String(e) }));
    setCriando(false);
    if (!r.ok) return setErro(r.error);
    onCriado(r.path, r.aviso);
  };
  const escolher = async () => {
    const d = await open({ directory: true, title: "Onde criar o projeto", defaultPath: pai || undefined });
    if (typeof d === "string") setPai(d);
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={(e) => { e.preventDefault(); criar(); }}>
        <div className="modal-head">
          <h2>Novo projeto</h2>
          <button type="button" className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="field-label">Nome</div>
        <input autoFocus className="input campo" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="ex.: estudo-api" />
        <div className="field-label">Criar dentro de</div>
        <div className="campo-pasta">
          <input className="input campo mono" value={pai} onChange={(e) => setPai(e.target.value)} />
          <button type="button" className="btn" title="Escolher pasta" onClick={escolher}><FolderOpen size={15} /></button>
        </div>
        <p className="faint cmp-explica">{nome && !invalido ? <>Vai criar <code>{juntarPasta(pai, nome)}</code> com git, pronto para vários agentes.</> : "Cria a pasta e o repositório git."}</p>
        {(erro || (nome && invalido)) && <div className="notice error"><AlertCircle size={14} /> {erro || invalido}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={!!invalido || !pai || criando}>{criando ? "Criando…" : "Criar projeto"}</button>
        </div>
      </form>
    </div>
  );
}
