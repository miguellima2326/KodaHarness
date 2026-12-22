import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  X, Puzzle, Store, Server, Link2, Search, RefreshCw, Download, Trash2, ArrowUpCircle, Plus,
  CheckCircle2, AlertTriangle, PauseCircle, Loader2,
} from "lucide-react";
import { useSettings, parseEnv } from "../settings";
import { Select } from "./Select";

type Tab = "instalados" | "loja" | "fontes" | "mcp";
interface Out { code: number | null; stdout: string; stderr: string }

interface Installed { id: string; version?: string; scope: string; enabled: boolean; projectPath?: string }
interface Available { pluginId: string; name: string; description?: string; marketplaceName: string; installCount?: number; category?: string }
interface Market { name: string; source?: string; repo?: string; url?: string; path?: string }
interface Mcp { name: string; target: string; status: string; tone: "ok" | "warn" | "bad" | "idle" }

const SCOPES = [
  { id: "user", label: "Usuário", hint: "Vale para todos os projetos" },
  { id: "project", label: "Projeto", hint: "Fica no .claude do projeto (compartilhado)" },
  { id: "local", label: "Local", hint: "Só neste projeto, só para você" },
];

function useClaude(home: string) {
  const s = useSettings();
  const program = s.engines.claude.program || "claude";
  const env = s.engines.claude.env;
  return useCallback(async (args: string[], cwd?: string): Promise<Out> =>
    invoke<Out>("run_capture", { program, args, cwd: cwd || home, env: parseEnv(env, home) }),
  [program, home, env]);
}

const SCOPE_LABEL: Record<string, string> = { user: "usuário", project: "projeto", local: "local", synced: "da conta claude.ai", builtin: "embutido" };
const SCOPE_HINT: Record<string, string> = {
  user: "Vale para todos os projetos", project: "Fica no .claude do projeto", local: "Só neste projeto, só para você",
  synced: "Sincronizado da sua conta no claude.ai (gerencie por lá)", builtin: "Vem com o Claude Code",
};
const MCP_STATUS: Record<string, string> = {
  "Connected": "Conectado", "Needs authentication": "Precisa de login", "Failed to connect": "Falha ao conectar",
  "Pending": "Aguardando", "Disabled": "Desativado",
};

function parseMcp(text: string): Mcp[] {
  const out: Mcp[] = [];
  for (const line of text.split("\n")) {
    const m = /^(.+?): (.+) - (.+)$/.exec(line.trim());
    if (!m) continue;
    const st = m[3].trim();
    const tone = st.startsWith("✔") ? "ok" : st.startsWith("!") ? "warn" : st.startsWith("✗") ? "bad" : "idle";
    const raw = st.replace(/^[✔✗!⏸]\s*/, "");
    out.push({ name: m[1], target: m[2], status: MCP_STATUS[raw] ?? raw, tone });
  }
  return out;
}

export function ExtensionsView({ home, onClose }: { home: string; onClose: () => void }) {
  const run = useClaude(home);
  const [tab, setTab] = useState<Tab>("instalados");
  const [installed, setInstalled] = useState<Installed[] | null>(null);
  const [available, setAvailable] = useState<Available[] | null>(null);
  const [markets, setMarkets] = useState<Market[] | null>(null);
  const [mcps, setMcps] = useState<Mcp[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [scope, setScope] = useState("user");

  const loadPlugins = useCallback(async () => {
    const r = await run(["plugin", "list", "--available", "--json"]);
    try {
      const d = JSON.parse(r.stdout);
      setInstalled(d.installed ?? []);
      setAvailable(d.available ?? []);
    } catch { setToast({ ok: false, text: r.stderr || "Não consegui ler a lista de plugins." }); setInstalled([]); setAvailable([]); }
  }, [run]);
  const loadMarkets = useCallback(async () => {
    const r = await run(["plugin", "marketplace", "list", "--json"]);
    try { setMarkets(JSON.parse(r.stdout)); } catch { setMarkets([]); }
  }, [run]);
  const loadMcp = useCallback(async () => {
    setMcps(null);
    const r = await run(["mcp", "list"]);
    setMcps(parseMcp(r.stdout));
  }, [run]);

  useEffect(() => { loadPlugins(); loadMarkets(); }, [loadPlugins, loadMarkets]);
  useEffect(() => { if (tab === "mcp" && mcps === null) loadMcp(); }, [tab]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); } }, [toast]);

  const act = async (key: string, args: string[], okText: string, reload: () => Promise<void>, cwd?: string) => {
    setBusy(key);
    try {
      const r = await run(args, cwd);
      if (r.code === 0) setToast({ ok: true, text: okText });
      else setToast({ ok: false, text: (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ") || "Falhou." });
      await reload();
    } catch (e) { setToast({ ok: false, text: String(e) }); }
    finally { setBusy(null); }
  };

  const installedIds = useMemo(() => new Set((installed ?? []).map((p) => p.id)), [installed]);
  const ql = q.toLowerCase();
  const filteredInstalled = (installed ?? []).filter((p) => !ql || p.id.toLowerCase().includes(ql));
  const filteredAvail = (available ?? []).filter((p) => !ql || p.name.toLowerCase().includes(ql) || p.description?.toLowerCase().includes(ql));

  const tabs: { id: Tab; label: string; icon: typeof Puzzle; count?: number }[] = [
    { id: "instalados", label: "Instalados", icon: Puzzle, count: installed?.length },
    { id: "loja", label: "Marketplace", icon: Store, count: available?.length },
    { id: "fontes", label: "Fontes", icon: Link2, count: markets?.length },
    { id: "mcp", label: "Servidores MCP", icon: Server, count: mcps?.length },
  ];

  return (
    <div className="page">
      <nav className="page-nav">
        <div className="page-nav-title">Extensões <span className="muted small">· Claude Code</span></div>
        {tabs.map((t) => (
          <button key={t.id} className={`page-tab ${tab === t.id ? "sel" : ""}`} onClick={() => { setTab(t.id); setQ(""); }}>
            <t.icon size={15} /> {t.label}{t.count != null && <span className="count">{t.count}</span>}
          </button>
        ))}
        <div className="page-nav-note">Plugins, skills, comandos e MCPs instalados aqui valem também no terminal.</div>
      </nav>
      <div className="page-body">
        <button className="icon-btn page-close" title="Fechar (Esc)" onClick={onClose}><X size={17} /></button>
        <div className="page-inner wide">
          {toast && <div className={`toast ${toast.ok ? "ok" : "bad"}`}>{toast.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />} {toast.text}</div>}

          {(tab === "instalados" || tab === "loja") && (
            <div className="ext-toolbar">
              <div className="search grow-search"><Search size={14} /><input placeholder={tab === "loja" ? "Buscar no marketplace…" : "Buscar plugins instalados…"} value={q} onChange={(e) => setQ(e.target.value)} /></div>
              {tab === "loja" && <Select down value={scope} options={SCOPES} title="Instalar em" onChange={setScope} />}
              <button className="btn" onClick={() => { setInstalled(null); setAvailable(null); loadPlugins(); }}><RefreshCw size={13} /> Atualizar</button>
            </div>
          )}

          {tab === "instalados" && (
            installed === null ? <Loading /> : (
              <div className="ext-list">
                {filteredInstalled.map((p) => {
                  const [name, market] = p.id.split("@");
                  const key = `${p.id}|${p.scope}|${p.projectPath ?? ""}`;
                  const locked = p.scope === "synced" || market === "builtin" || market === "synced";
                  const scopeArg = ["user", "project", "local"].includes(p.scope) ? ["--scope", p.scope] : [];
                  // escopo de projeto/local: o comando precisa rodar dentro da pasta do projeto
                  const where = p.scope === "project" || p.scope === "local" ? p.projectPath : undefined;
                  return (
                    <div key={key} className={`ext-item ${p.enabled ? "" : "disabled"}`}>
                      <div className="ext-icon"><Puzzle size={16} /></div>
                      <div className="ext-main">
                        <div className="ext-name">{name} {p.version && p.version !== "unknown" && <span className="ver">v{p.version}</span>}</div>
                        <div className="ext-meta">
                          {market && market !== "synced" && <span className="pill">{market}</span>}
                          <span className="pill" title={SCOPE_HINT[p.scope] ?? ""}>{SCOPE_LABEL[p.scope] ?? p.scope}</span>
                          {where && <span className="muted">{where.replace(home, "~")}</span>}
                        </div>
                      </div>
                      {busy === key ? <Loader2 size={16} className="spin" /> : (
                        <div className="ext-actions">
                          {!locked && <button className="icon-btn" title="Atualizar" onClick={() => act(key, ["plugin", "update", p.id, ...scopeArg, "--yes"], `${name} atualizado`, loadPlugins, where)}><ArrowUpCircle size={15} /></button>}
                          {!locked && <button className="icon-btn danger" title="Desinstalar" onClick={() => act(key, ["plugin", "uninstall", p.id, ...scopeArg, "--yes"], `${name} removido`, loadPlugins, where)}><Trash2 size={15} /></button>}
                          <Toggle on={p.enabled} disabled={locked} onChange={(v) => act(key, ["plugin", v ? "enable" : "disable", p.id, ...scopeArg], `${name} ${v ? "ativado" : "desativado"}`, loadPlugins, where)} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === "loja" && (
            available === null ? <Loading /> : (
              <div className="ext-grid">
                {filteredAvail.slice(0, 120).map((p) => {
                  const has = installedIds.has(p.pluginId);
                  return (
                    <div key={p.pluginId} className="ext-card">
                      <div className="ext-card-head">
                        <div className="ext-icon"><Store size={15} /></div>
                        <div className="ext-main">
                          <div className="ext-name">{p.name}</div>
                          <div className="ext-meta"><span className="pill">{p.marketplaceName}</span>{p.installCount ? <span className="muted">{p.installCount.toLocaleString("pt-BR")} instalações</span> : null}</div>
                        </div>
                      </div>
                      <p className="ext-desc">{p.description}</p>
                      <div className="ext-card-foot">
                        {has ? <span className="installed"><CheckCircle2 size={13} /> Instalado</span> :
                          busy === p.pluginId ? <span className="muted"><Loader2 size={14} className="spin" /> Instalando…</span> :
                          <button className="btn primary small" onClick={() => act(p.pluginId, ["plugin", "install", p.pluginId, "--scope", scope], `${p.name} instalado`, loadPlugins)}><Download size={13} /> Instalar</button>}
                      </div>
                    </div>
                  );
                })}
                {filteredAvail.length > 120 && <div className="muted">Mostrando 120 de {filteredAvail.length}. Refine a busca.</div>}
              </div>
            )
          )}

          {tab === "fontes" && <Markets markets={markets} busy={busy} act={act} reload={async () => { await loadMarkets(); await loadPlugins(); }} />}
          {tab === "mcp" && <McpTab mcps={mcps} busy={busy} act={act} reload={loadMcp} />}
        </div>
      </div>
    </div>
  );
}

function Loading() {
  return <div className="loading"><Loader2 size={18} className="spin" /> Carregando…</div>;
}

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button disabled={disabled} className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} role="switch" aria-checked={on}><span /></button>;
}

type Act = (key: string, args: string[], okText: string, reload: () => Promise<void>, cwd?: string) => Promise<void>;

function Markets({ markets, busy, act, reload }: { markets: Market[] | null; busy: string | null; act: Act; reload: () => Promise<void> }) {
  const [src, setSrc] = useState("");
  return (
    <>
      <h2>Fontes de marketplace</h2>
      <p className="muted">Repositórios de onde vêm os plugins. Aceita <code>dono/repo</code> do GitHub, URL ou pasta local.</p>
      <div className="ext-toolbar">
        <div className="search grow-search"><Link2 size={14} /><input placeholder="ex.: anthropics/claude-plugins-official" value={src} onChange={(e) => setSrc(e.target.value)} /></div>
        <button className="btn primary" disabled={!src.trim() || busy === "add-mk"} onClick={() => act("add-mk", ["plugin", "marketplace", "add", src.trim()], "Fonte adicionada", reload).then(() => setSrc(""))}><Plus size={13} /> Adicionar</button>
        <button className="btn" onClick={() => act("upd-mk", ["plugin", "marketplace", "update"], "Fontes atualizadas", reload)}><RefreshCw size={13} className={busy === "upd-mk" ? "spin" : ""} /> Atualizar todas</button>
      </div>
      {markets === null ? <Loading /> : (
        <div className="ext-list">
          {markets.map((m) => (
            <div key={m.name} className="ext-item">
              <div className="ext-icon"><Store size={16} /></div>
              <div className="ext-main">
                <div className="ext-name">{m.name}</div>
                <div className="ext-meta"><span className="pill">{m.source}</span><span className="muted">{m.repo ?? m.url ?? m.path}</span></div>
              </div>
              {busy === "rm-" + m.name ? <Loader2 size={16} className="spin" /> :
                <button className="icon-btn danger" title="Remover fonte" onClick={() => act("rm-" + m.name, ["plugin", "marketplace", "remove", m.name], "Fonte removida", reload)}><Trash2 size={15} /></button>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function McpTab({ mcps, busy, act, reload }: { mcps: Mcp[] | null; busy: string | null; act: Act; reload: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [transport, setTransport] = useState("http");
  const [scope, setScope] = useState("user");
  const add = () => {
    const args = transport === "stdio"
      ? ["mcp", "add", "--scope", scope, name.trim(), "--", ...target.trim().split(/\s+/)]
      : ["mcp", "add", "--scope", scope, "--transport", transport, name.trim(), target.trim()];
    act("add-mcp", args, `MCP ${name} adicionado`, reload).then(() => { setName(""); setTarget(""); });
  };
  const icon = (t: Mcp["tone"]) => t === "ok" ? <CheckCircle2 size={14} /> : t === "warn" ? <AlertTriangle size={14} /> : t === "bad" ? <AlertTriangle size={14} /> : <PauseCircle size={14} />;
  return (
    <>
      <h2>Servidores MCP</h2>
      <p className="muted">Ferramentas externas que o Claude pode usar. Os de plugins e do claude.ai aparecem aqui também.</p>
      <div className="mcp-form">
        <input placeholder="nome" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
        <Select down value={transport} onChange={setTransport} options={[
          { id: "http", label: "HTTP", hint: "Servidor remoto (URL)" },
          { id: "sse", label: "SSE", hint: "Servidor remoto antigo (URL)" },
          { id: "stdio", label: "Comando", hint: "Programa local (ex.: npx pacote)" },
        ]} />
        <input className="grow" placeholder={transport === "stdio" ? "npx -y @pacote/mcp" : "https://exemplo.com/mcp"} value={target} onChange={(e) => setTarget(e.target.value)} spellCheck={false} />
        <Select down value={scope} options={SCOPES} onChange={setScope} />
        <button className="btn primary" disabled={!name.trim() || !target.trim() || busy === "add-mcp"} onClick={add}><Plus size={13} /> Adicionar</button>
      </div>
      <div className="ext-toolbar"><button className="btn" onClick={reload}><RefreshCw size={13} /> Verificar de novo</button></div>
      {mcps === null ? <div className="loading"><Loader2 size={18} className="spin" /> Verificando a saúde dos servidores…</div> : (
        <div className="ext-list">
          {mcps.map((m) => {
            const removable = !m.name.startsWith("claude.ai ") && !m.name.startsWith("plugin:");
            return (
              <div key={m.name} className="ext-item">
                <div className={`mcp-dot ${m.tone}`}>{icon(m.tone)}</div>
                <div className="ext-main">
                  <div className="ext-name">{m.name}</div>
                  <div className="ext-meta"><span className="muted mono">{m.target}</span></div>
                </div>
                <span className={`mcp-status ${m.tone}`}>{m.status}</span>
                {removable && (busy === "rm-" + m.name ? <Loader2 size={16} className="spin" /> :
                  <button className="icon-btn danger" title="Remover" onClick={() => act("rm-" + m.name, ["mcp", "remove", m.name], `MCP ${m.name} removido`, reload)}><Trash2 size={15} /></button>)}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
