import { Plus, Server, SquareTerminal, X } from "lucide-react";
import { maquina } from "../remote";
import { TerminalPane } from "./Terminal";

/** Terminal aberto direto numa máquina por SSH, sem sessão (specs/024). */
export type TermMaquina = { id: string; maquina: string; n: number; cwd: string };

export function TerminalMaquina({ t, onNovo, onFechar }: { t: TermMaquina; onNovo: () => void; onFechar: () => void }) {
  const m = maquina(t.maquina);
  return (
    <div className="term-view">
      <header className="chat-head" data-tauri-drag-region>
        <SquareTerminal size={18} className="cmp-ico" />
        <div className="chat-title">
          <h1>Terminal {t.n}</h1>
          <div className="chat-sub"><span className="mach-tag"><Server size={11} /> {m?.name ?? "máquina removida"}</span>{m && <span className="corta">{m.target}</span>}</div>
        </div>
        {m && <button className="icon-btn" title={`Novo terminal em ${m.name}`} aria-label={`Novo terminal em ${m.name}`} onClick={onNovo}><Plus size={16} /></button>}
        <button className="icon-btn" title="Fechar o terminal (encerra o que estiver rodando nele)" aria-label="Fechar o terminal" onClick={onFechar}><X size={16} /></button>
      </header>
      <TerminalPane key={t.id} id={t.id} cwd={t.cwd} focus />
    </div>
  );
}
