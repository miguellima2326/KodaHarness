import { useEffect, useRef, useState } from "react";
import { Ellipsis, type LucideIcon } from "lucide-react";

export type Acao = { nome: string; icone: LucideIcon; agir: () => void; title?: string; ligado?: boolean; desativada?: boolean };

/** Menu "⋯": as ações do cabeçalho que não cabem em janela estreita (specs/022, FR-004). */
export function MenuMais({ acoes }: { acoes: Acao[] }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!aberto) return;
    raiz.current?.querySelector<HTMLButtonElement>(".mais-menu button:not(:disabled)")?.focus();
    const fora = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAberto(false);
      botao.current?.focus();
    };
    window.addEventListener("mousedown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("mousedown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [aberto]);
  const setas = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const l = [...raiz.current!.querySelectorAll<HTMLButtonElement>(".mais-menu button:not(:disabled)")];
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus();
  };
  return (
    <div className="mais" ref={raiz}>
      <button ref={botao} className={`icon-btn ${aberto ? "on" : ""}`} title="Mais ações" aria-label="Mais ações" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto(!aberto)}><Ellipsis size={16} /></button>
      {aberto && (
        <div className="mais-menu" role="menu" onKeyDown={setas}>
          {acoes.map(({ nome, icone: Icone, agir, title, ligado, desativada }) => (
            <button key={nome} role="menuitem" className={ligado ? "on" : ""} title={title} disabled={desativada} onClick={() => { setAberto(false); agir(); }}>
              <Icone size={14} /> <span>{nome}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
