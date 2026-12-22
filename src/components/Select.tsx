import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronUp } from "lucide-react";
import type { Option } from "../types";
export type { Option };

/** Seletor estilizado. Abre para cima por padrão (compositor) ou para baixo com `down`; vira sozinho se não couber. */
export function Select({
  value, options, onChange, title, down, wide,
}: {
  value: string;
  options: Option[];
  onChange: (id: string) => void;
  title?: string;
  down?: boolean;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [flip, setFlip] = useState({ right: false, vertical: false });

  // Mantém o menu dentro da janela: alinha pela direita ou abre para o outro lado se não couber.
  useLayoutEffect(() => {
    if (!open) { setFlip({ right: false, vertical: false }); return; }
    const m = menu.current?.getBoundingClientRect();
    if (!m) return;
    setFlip({ right: m.right > window.innerWidth - 8, vertical: m.bottom > window.innerHeight - 8 || m.top < 8 });
  }, [open]);
  const cur = options.find((o) => o.id === value) ?? options[0] ?? { id: value, label: value };
  const Icon = cur.icon;

  useEffect(() => {
    if (!open) return;
    setHi(Math.max(0, options.findIndex((o) => o.id === value)));
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open, options, value]);

  const hasIcons = options.some((o) => o.icon);
  const pick = (id: string) => { onChange(id); setOpen(false); };

  return (
    <div
      className={`sel ${open ? "open" : ""} ${(down ? !flip.vertical : flip.vertical) ? "down" : ""} ${flip.right ? "right" : ""} ${wide ? "wide" : ""}`} ref={root}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
        if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => (h + 1) % options.length); }
        if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => (h - 1 + options.length) % options.length); }
        if (e.key === "Enter") { e.preventDefault(); pick(options[hi].id); }
      }}
    >
      <button className={`sel-btn ${cur.tone ?? ""}`} title={title} onClick={() => setOpen(!open)}>
        {Icon && <Icon size={13} />}
        <span>{cur.label}</span>
        <ChevronUp size={12} className="sel-chev" />
      </button>
      {open && (
        <div className="sel-menu" role="listbox" ref={menu}>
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
        </div>
      )}
    </div>
  );
}
