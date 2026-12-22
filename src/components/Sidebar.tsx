import { useMemo, useState } from "react";
import { ChevronDown, FolderOpen, Plus, RefreshCw, Search, GitBranch, Settings, Puzzle, Server, Bot } from "lucide-react";
import type { EngineId, Session, Usage } from "../types";
import { adapterOf, ENGINE_ORDER } from "../engines";
import { useSettings } from "../settings";
import { rotuloDaPasta } from "../remote";
import { ehRemota, separar } from "../remote-logic";
import { EngineBadge } from "./EngineBadge";

function timeAgo(ms: number) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  return new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function projectName(cwd: string, home: string) {
  if (!cwd) return "(sem pasta)";
  if (ehRemota(cwd)) cwd = separar(cwd).path;
  if (cwd === home) return "~";
  return cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd;
}

function StatusDot({ s }: { s: Session }) {
  const cls = s.status === "waiting" ? "waiting" : s.status === "running" ? "running" : s.live ? "live" : "";
  return <span className={`dot ${cls}`} />;
}

export function Sidebar({
  sessions, selected, home, usage, view, onSelect, onNew, onRefresh, onView,
}: {
  sessions: Session[];
  selected?: string;
  home: string;
  usage: Usage;
  view: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRefresh: () => void;
  onView: (v: "settings" | "extensions" | "setup") => void;
}) {
  const settings = useSettings();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<EngineId | "all">("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const engines = ENGINE_ORDER.filter((e) => settings.engines[e].enabled || sessions.some((s) => s.engine === e));

  const { active, groups } = useMemo(() => {
    const ql = q.toLowerCase();
    const filtered = sessions.filter(
      (s) => (filter === "all" || s.engine === filter) && (!ql || s.title.toLowerCase().includes(ql) || s.cwd.toLowerCase().includes(ql)),
    );
    const active = filtered.filter((s) => s.live || s.status !== "idle");
    const map = new Map<string, Session[]>();
    for (const s of filtered) {
      if (s.live || s.status !== "idle") continue;
      if (!map.has(s.cwd)) map.set(s.cwd, []);
      map.get(s.cwd)!.push(s);
    }
    const groups = [...map.entries()].sort((a, b) => b[1][0].updatedMs - a[1][0].updatedMs);
    return { active, groups };
  }, [sessions, q, filter]);

  const pct = usage.utilization != null ? Math.round(usage.utilization * 100) : null;
  const resets = usage.resetsAt
    ? new Date(usage.resetsAt * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;

  const row = (s: Session) => (
    <button
      key={s.localId}
      className={`row ${s.localId === selected && view === "chat" ? "sel" : ""} ${s.unread ? "unread" : ""}`}
      onClick={() => onSelect(s.localId)}
      title={`${adapterOf(s.engine).label} · ${rotuloDaPasta(s.cwd) ? rotuloDaPasta(s.cwd) + ": " + separar(s.cwd).path : s.cwd}`}
    >
      <StatusDot s={s} />
      <EngineBadge engine={s.engine} size={15} />
      <span className="row-title">{s.title}</span>
      {s.status === "waiting"
        ? <span className="row-wait" title="Esperando você (permissão ou pergunta)">esperando</span>
        : <span className="row-time">{timeAgo(s.updatedMs)}</span>}
    </button>
  );

  return (
    <aside className="sidebar">
      <div className="side-top" data-tauri-drag-region>
        <span className="brand"><img src="/koda.svg" width={20} height={20} alt="" /> Koda</span>
        <button className="icon-btn" title="Recarregar histórico" onClick={onRefresh}><RefreshCw size={15} /></button>
        <button className="icon-btn accent" title="Nova sessão (Ctrl+N)" onClick={onNew}><Plus size={16} /></button>
      </div>
      <div className="search">
        <Search size={14} />
        <input placeholder="Buscar sessões…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters">
        <button className={`chip ${filter === "all" ? "sel" : ""}`} onClick={() => setFilter("all")}>Todos</button>
        {engines.map((e) => (
          <button key={e} className={`chip ${filter === e ? "sel" : ""}`} onClick={() => setFilter(filter === e ? "all" : e)} title={adapterOf(e).label}>
            <EngineBadge engine={e} size={13} /> {adapterOf(e).label.split(" ")[0]}
          </button>
        ))}
      </div>

      <div className="side-scroll">
        {active.length > 0 && (
          <div className="group">
            <div className="group-head static">Ativas</div>
            {active.map(row)}
          </div>
        )}
        {groups.map(([cwd, list]) => {
          const isCol = collapsed[cwd] ?? false;
          const branch = list.find((s) => s.branch)?.branch;
          return (
            <div className="group" key={cwd}>
              <button className="group-head" onClick={() => setCollapsed({ ...collapsed, [cwd]: !isCol })} title={cwd}>
                <ChevronDown size={13} className={`chev ${isCol ? "" : "open"}`} />
                <FolderOpen size={13} />
                <span className="group-name">{projectName(cwd, home)}</span>
                {rotuloDaPasta(cwd) && <span className="mach-tag" title={separar(cwd).path}><Server size={10} /> {rotuloDaPasta(cwd)}</span>}
                {branch && <span className="branch"><GitBranch size={11} />{branch}</span>}
                <span className="count">{list.length}</span>
              </button>
              {!isCol && list.slice(0, 30).map(row)}
            </div>
          );
        })}
        {groups.length === 0 && <div className="side-empty">Nenhuma sessão{q ? " encontrada" : ""}.</div>}
      </div>

      <div className="side-foot">
        <div className="usage" title="Uso da janela de 5 horas da assinatura do Claude">
          <div className="usage-label">
            <span>Limite 5h · Claude</span>
            <span>{pct != null ? `${pct}%` : "—"}{resets ? ` · renova ${resets}` : ""}</span>
          </div>
          <div className="bar"><div className="fill" style={{ width: `${pct ?? 0}%` }} /></div>
        </div>
        <div className="foot-btns">
          <button className={`foot-btn icon ${view === "setup" ? "sel" : ""}`} onClick={() => onView("setup")} title="Agentes prontos? (instalar e entrar)"><Bot size={15} /></button>
          <button className={`foot-btn ${view === "extensions" ? "sel" : ""}`} onClick={() => onView("extensions")}><Puzzle size={15} /> Extensões</button>
          <button className={`foot-btn ${view === "settings" ? "sel" : ""}`} onClick={() => onView("settings")}><Settings size={15} /> Configurações</button>
        </div>
      </div>
    </aside>
  );
}
