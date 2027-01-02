import { useEscPorCima } from "../layout";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  X, Puzzle, Store, Server, Link2, Search, RefreshCw, Download, Trash2, ArrowUpCircle, Plus,
  CheckCircle2, AlertTriangle, PauseCircle, Loader2,
  Globe, LogIn, TerminalSquare,
} from "lucide-react";
import { useSettings, parseEnv } from "../settings";
import { Select } from "./Select";
import { adapterOf } from "../engines";
import { AGENTES, addNoTerminal, argsAdd, comandoLoginMcp, lerEnv, linhaDeComando, validarMcp, type Agente, type NovoServidorMcp, type ServidorMcp } from "../agents-logic";
import { AbaNavegador } from "./Navegador";
import { TerminalPane, closeTerminal } from "./Terminal";
import { adicionarMcp, listarMcp, pastaDoTerminal, removerMcp, type Onde } from "../agents";

type Tab = "instalados" | "loja" | "fontes" | "mcp" | "navegador";
interface Out { code: number | null; stdout: string; stderr: string }

interface Installed { id: string; version?: string; scope: string; enabled: boolean; projectPath?: string }
interface Available { pluginId: string; name: string; description?: string; marketplaceName: string; installCount?: number; category?: string }
interface Market { name: string; source?: string; repo?: string; url?: string; path?: string }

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

export function ExtensionsView({ home, onClose }: { home: string; onClose: () => void }) {
  const run = useClaude(home);
  const [tab, setTab] = useState<Tab>("instalados");
  const [installed, setInstalled] = useState<Installed[] | null>(null);
  const [available, setAvailable] = useState<Available[] | null>(null);
  const [markets, setMarkets] = useState<Market[] | null>(null);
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

  useEffect(() => { loadPlugins(); loadMarkets(); }, [loadPlugins, loadMarkets]);
  useEscPorCima(true, onClose);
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
    { id: "mcp", label: "Servidores MCP", icon: Server },
    { id: "navegador", label: "Navegador", icon: Globe },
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
          {tab === "navegador" && <AbaNavegador />}
          {tab === "mcp" && <McpTab home={home} toast={(ok, text) => setToast({ ok, text })} />}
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

function McpTab({ home, toast }: { home: string; toast: (ok: boolean, text: string) => void }) {
  const s = useSettings();
  const maquinas = s.machines ?? [];
  const [agente, setAgente] = useState<Agente>("claude");
  const [onde, setOnde] = useState<Onde>("local");
  const [lista, setLista] = useState<ServidorMcp[] | null>(null);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [apagar, setApagar] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"web" | "comando">("web");
  const [alvo, setAlvo] = useState("");
  const [env, setEnv] = useState("");
  const [scope, setScope] = useState("user");
  const [term, setTerm] = useState<{ id: string; cmd: string; titulo: string; dica: string; pasta: string } | null>(null);
  const seq = useRef(0);

  const abrirTerminal = async (cmd: string, titulo: string, dica: string) => {
    if (term) closeTerminal(term.id);
    setTerm({ id: `mcp-${++seq.current}`, cmd, titulo, dica, pasta: await pastaDoTerminal(onde, home) });
  };
  const fecharTerminal = () => { if (term) closeTerminal(term.id); setTerm(null); carregar(); };
  useEffect(() => () => { if (term) closeTerminal(term.id); }, [term]);

  const carregar = useCallback(async () => {
    setLista(null);
    setErro("");
    setApagar(null);
    try { setLista(await listarMcp(agente, onde, home)); }
    catch (e) { setErro(String(e).replace(/^Error: /, "")); setLista([]); }
  }, [agente, onde, home]);
  useEffect(() => { carregar(); }, [carregar]);

  const novo: NovoServidorMcp = { nome: nome.trim(), tipo, comando: tipo === "comando" ? alvo : "", url: tipo === "web" ? alvo : "", env: tipo === "comando" ? lerEnv(env) : {} };
  const invalido = nome.trim() && alvo.trim() ? validarMcp(novo) : null;

  const add = async () => {
    if (!nome.trim() || !alvo.trim() || invalido) return;
    if (addNoTerminal(agente, novo)) {
      // O Codex abre o login do servidor já no `mcp add`: roda no terminal para dar para concluir.
      abrirTerminal(linhaDeComando(agente, argsAdd(agente, novo)), `Adicionando ${novo.nome} ao ${adapterOf(agente).label}`, "se abrir o navegador, conclua o login lá");
      setNome(""); setAlvo(""); setEnv("");
      return;
    }
    setBusy("add");
    try {
      await adicionarMcp(agente, onde, home, novo, scope);
      toast(true, `MCP ${novo.nome} adicionado ao ${adapterOf(agente).label}`);
      setNome(""); setAlvo(""); setEnv("");
      await carregar();
    } catch (e) { toast(false, String(e).replace(/^Error: /, "")); }
    finally { setBusy(null); }
  };
  const rm = async (n: string) => {
    setBusy("rm-" + n);
    try {
      await removerMcp(agente, onde, home, n);
      toast(true, `MCP ${n} removido`);
      await carregar();
    } catch (e) { toast(false, String(e).replace(/^Error: /, "")); }
    finally { setBusy(null); setApagar(null); }
  };

  const icon = (t: ServidorMcp["tom"]) => t === "ok" ? <CheckCircle2 size={14} /> : t === "warn" || t === "bad" ? <AlertTriangle size={14} /> : <PauseCircle size={14} />;
  const nomeAg = adapterOf(agente).label;
  return (
    <>
      <h2>Servidores MCP</h2>
      <p className="muted">Ferramentas externas que o agente pode usar. Tudo é gravado na configuração do próprio agente, pelo programa dele.</p>
      <div className="ext-toolbar">
        <Select down value={agente} onChange={(v) => setAgente(v as Agente)}
          options={AGENTES.map((a) => ({ id: a, label: adapterOf(a).label }))} />
        {maquinas.length > 0 && (
          <Select down value={onde} onChange={setOnde}
            options={[{ id: "local", label: "Este computador" }, ...maquinas.map((m) => ({ id: m.id, label: m.name, hint: m.target }))]} />
        )}
        <span className="grow" />
        <button className="btn" onClick={carregar}><RefreshCw size={13} /> Verificar de novo</button>
      </div>
      <div className="mcp-form">
        <input placeholder="nome" value={nome} onChange={(e) => setNome(e.target.value)} spellCheck={false} />
        <Select down value={tipo} onChange={(v) => setTipo(v as "web" | "comando")} options={[
          { id: "web", label: "Endereço web", hint: "Servidor remoto (URL)" },
          { id: "comando", label: "Comando", hint: "Programa local (ex.: npx pacote)" },
        ]} />
        <input className="grow" placeholder={tipo === "comando" ? "npx -y @pacote/mcp" : "https://exemplo.com/mcp"} value={alvo} onChange={(e) => setAlvo(e.target.value)} spellCheck={false} />
        {agente === "claude" && <Select down value={scope} options={SCOPES} onChange={setScope} />}
        <button className="btn primary" disabled={!nome.trim() || !alvo.trim() || !!invalido || busy === "add"} onClick={add}>
          {busy === "add" ? <Loader2 size={13} className="spin" /> : <Plus size={13} />} Adicionar
        </button>
      </div>
      {tipo === "comando" && (
        <textarea className="mcp-env" rows={2} placeholder={"Variáveis de ambiente, uma por linha (opcional)\nCHAVE=valor"} value={env} onChange={(e) => setEnv(e.target.value)} spellCheck={false} />
      )}
      {invalido && <div className="notice error"><AlertTriangle size={13} /> {invalido}</div>}
      {erro && <div className="notice error"><AlertTriangle size={13} /> {erro}</div>}
      {term && (
        <div className="setup-term">
          <div className="setup-term-head">
            <TerminalSquare size={14} /><span>{term.titulo}</span><span className="faint">· {term.dica}; Ctrl+C cancela</span>
            <span className="grow" /><button className="btn sm" onClick={fecharTerminal}>Fechar terminal</button>
          </div>
          <div className="setup-term-body"><TerminalPane key={term.id} id={term.id} cwd={term.pasta} command={term.cmd} focus /></div>
        </div>
      )}
      {lista === null ? <div className="loading"><Loader2 size={18} className="spin" /> Perguntando ao {nomeAg}…</div> : (
        <div className="ext-list">
          {lista.length === 0 && !erro && <div className="muted">Nenhum servidor MCP no {nomeAg}.</div>}
          {lista.map((m) => (
            <div key={m.nome} className="ext-item">
              <div className={`mcp-dot ${m.tom}`}>{icon(m.tom)}</div>
              <div className="ext-main">
                <div className="ext-name">{m.nome}</div>
                {m.destino && <div className="ext-meta"><span className="muted mono">{m.destino}</span></div>}
              </div>
              <span className={`mcp-status ${m.tom}`}>{m.estado}</span>
              {m.tom === "warn" && comandoLoginMcp(agente, m) && (
                <button className="btn sm" title={comandoLoginMcp(agente, m)!} onClick={() => abrirTerminal(comandoLoginMcp(agente, m)!, `Entrando em ${m.nome}`,
                  agente === "claude" ? "digite /mcp, escolha o servidor e conclua o login; depois /exit" : "conclua o login no navegador")}>
                  <LogIn size={13} /> Entrar
                </button>
              )}
              {m.removivel && (busy === "rm-" + m.nome ? <Loader2 size={16} className="spin" /> : apagar === m.nome ? (
                <>
                  <button className="btn sm" onClick={() => setApagar(null)}>Cancelar</button>
                  <button className="btn sm danger" onClick={() => rm(m.nome)}>Remover</button>
                </>
              ) : (
                <button className="icon-btn danger" title={agente === "opencode" ? "Remover (o Koda edita ~/.config/opencode/opencode.json)" : "Remover"} onClick={() => setApagar(m.nome)}><Trash2 size={15} /></button>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
