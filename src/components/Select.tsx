import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { posicaoDaLista } from "../lista-logic";
import { Check, ChevronUp } from "lucide-react";
import type { Option } from "../types";
export type { Option };

/** Seletor estilizado. Abre para cima por padrão (compositor) ou para baixo com `down`; vira sozinho se não couber. */
export function Select({
  value, options, onChange, title, down, wide, icone,
}: {
  value: string;
  options: Option[];
  onChange: (id: string) => void;
  title?: string;
  down?: boolean;
  wide?: boolean;
  /** Para a opção sem ícone, quando só ele cabe (caixa de mensagem estreita). */
  icone?: Option["icon"];
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });

  // A lista vai para o <body>, presa à janela: assim nenhum painel ou janela interna a corta, e sempre rola.
  useLayoutEffect(() => {
    if (!open) { setPos({ visibility: "hidden" }); return; }
    const colocar = () => {
      const b = root.current?.getBoundingClientRect();
      const m = menu.current;
      if (b && m) setPos(posicaoDaLista(b, { largura: m.offsetWidth, altura: m.scrollHeight }, { largura: window.innerWidth, altura: window.innerHeight }, !!down, !!wide));
    };
    colocar();
    const rolou = (e: Event) => { if (!menu.current?.contains(e.target as Node)) colocar(); };
    window.addEventListener("resize", colocar);
    window.addEventListener("scroll", rolou, true);
    return () => { window.removeEventListener("resize", colocar); window.removeEventListener("scroll", rolou, true); };
  }, [open, options, down, wide]);

  // Navegando pelo teclado, a opção marcada continua à vista.
  useEffect(() => { if (open) menu.current?.querySelector(".sel-opt.hi")?.scrollIntoView({ block: "nearest" }); }, [open, hi]);
  const cur = options.find((o) => o.id === value) ?? options[0] ?? { id: value, label: value };
  const Icon = cur.icon;
  const Reserva = Icon ? undefined : icone;
  const nome = title ? `${title}: ${cur.label}` : undefined;

  useEffect(() => {
    if (!open) return;
    setHi(Math.max(0, options.findIndex((o) => o.id === value)));
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open, options, value]);

  const hasIcons = options.some((o) => o.icon);
  const pick = (id: string) => { onChange(id); setOpen(false); };

  return (
    <div
      className={`sel ${open ? "open" : ""} ${wide ? "wide" : ""}`} ref={root}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
        if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => (h + 1) % options.length); }
        if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => (h - 1 + options.length) % options.length); }
        if (e.key === "Enter") { e.preventDefault(); pick(options[hi].id); }
      }}
    >
      <button className={`sel-btn ${cur.tone ?? ""}`} title={nome} aria-label={nome} aria-expanded={open} onClick={() => setOpen(!open)}>
        {Icon && <Icon size={13} />}
        {Reserva && <i className="sel-reserva"><Reserva size={13} /></i>}
        <span>{cur.label}</span>
        <ChevronUp size={12} className="sel-chev" />
      </button>
      {open && createPortal(
        <div className="sel-menu" role="listbox" ref={menu} style={pos}>
          {title && <div className="sel-title">{title}</div>}
          {options.map((o, i) => {
            const OIcon = o.icon;
            return (
              <button
                key={o.id} role="option" aria-selected={o.id === value}
                className={`sel-opt ${i === hi ? "hi" : ""} ${o.tone ?? ""}`}
                onMouseEnter={() => setHi(i)} onClick={() => pick(o.id)}
              >
                {hasIcons && <span className="sel-ico">{OIcon && <OIcon size={15} />}</span>}
                <span className="sel-txt">
                  <span className="sel-label">{o.label}</span>
                  {o.hint && <span className="sel-hint">{o.hint}</span>}
                </span>
                {o.id === value && <Check size={14} className="sel-check" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
