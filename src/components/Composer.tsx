import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Square, Slash } from "lucide-react";
import type { Session, SlashCommand } from "../types";
import { adapterOf, modeOptions, modelOptions } from "../engines";
import { cachedCommands } from "../settings";
import { Select } from "./Select";
import { EngineBadge } from "./EngineBadge";

export function Composer({
  s, onSend, onInterrupt, onOption,
}: {
  s: Session;
  onSend: (t: string) => void;
  onInterrupt: () => void;
  onOption: (k: "model" | "permissionMode", v: string) => void;
}) {
  const [text, setText] = useState(s.rascunho ?? "");
  const [hi, setHi] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const busy = s.status !== "idle";
  const adapter = adapterOf(s.engine);

  useEffect(() => { ta.current?.focus(); }, [s.localId]);

  const all: SlashCommand[] = useMemo(
    () => s.commands ?? cachedCommands(s.engine) ?? [],
    [s.commands, s.engine],
  );
  const slash = /^\/(\S*)$/.exec(text);
  const matches = useMemo(() => {
    if (!slash || dismissed) return [];
    const q = slash[1].toLowerCase();
    return all
      .filter((c) => c.name.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, 12);
  }, [slash?.[1], all, dismissed]);

  useEffect(() => setHi(0), [slash?.[1]]);

  const resize = () => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 260) + "px";
  };

  const complete = (c: SlashCommand) => {
    setText(`/${c.name} `);
    setTimeout(() => { ta.current?.focus(); resize(); });
  };

  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText("");
    setDismissed(false);
    setTimeout(resize);
    onSend(t);
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        {matches.length > 0 && (
          <div className="slash-menu">
            <div className="sel-title">Comandos · {adapter.label}</div>
            {matches.map((c, i) => (
              <button key={c.name} className={`slash-opt ${i === hi ? "hi" : ""}`} onMouseEnter={() => setHi(i)} onClick={() => complete(c)}>
                <span className="slash-name">/{c.name}</span>
                {c.hint && <span className="slash-hint">{c.hint}</span>}
                <span className="slash-desc">{c.description}</span>
              </button>
            ))}
          </div>
        )}
        <textarea
          ref={ta} rows={1} value={text}
          placeholder={busy ? `${adapter.label} está trabalhando…` : `Mensagem para ${adapter.label} — digite / para comandos`}
          onChange={(e) => { setText(e.target.value); setDismissed(false); resize(); }}
          onKeyDown={(e) => {
            if (matches.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => (h + 1) % matches.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => (h - 1 + matches.length) % matches.length); return; }
              if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && matches[hi] && text !== `/${matches[hi].name}`)) {
                e.preventDefault(); complete(matches[hi]); return;
              }
              if (e.key === "Escape") { e.preventDefault(); setDismissed(true); return; }
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
            if (e.key === "Escape" && busy) onInterrupt();
          }}
        />
        <div className="composer-bar">
          <span className="engine-chip"><EngineBadge engine={s.engine} /> {adapter.label}</span>
          <Select title="Modelo" value={s.model} options={modelOptions(s)} onChange={(v) => onOption("model", v)} />
          <Select title="Permissões" value={s.permissionMode} options={modeOptions(s)} onChange={(v) => onOption("permissionMode", v)} />
          <button className="icon-btn" title="Comandos" onClick={() => { setText("/"); setDismissed(false); ta.current?.focus(); }}>
            <Slash size={14} />
          </button>
          <span className="grow" />
          {busy ? (
            <button className="send stop" title="Interromper (Esc)" onClick={onInterrupt}><Square size={14} /></button>
          ) : (
            <button className="send" title="Enviar (Enter)" disabled={!text.trim()} onClick={submit}><ArrowUp size={16} /></button>
          )}
        </div>
      </div>
    </div>
  );
}
