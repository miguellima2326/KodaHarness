import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { X, SlidersHorizontal, Bot, Palette, CheckCircle2, XCircle, RefreshCw, FolderOpen, Server } from "lucide-react";
import type { EngineId } from "../types";
import { adapterOf, ENGINE_ORDER, modelOptions, modeOptions } from "../engines";
import { ACCENTS, cacheModels, updateEngine, updateSettings, useSettings, type Accent } from "../settings";
import { EngineBadge } from "./EngineBadge";
import { MachinesSection } from "./Machines";
import { Select } from "./Select";

type Tab = "geral" | "agentes" | "maquinas" | "aparencia";

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} role="switch" aria-checked={on}><span /></button>;
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-txt"><div className="set-row-title">{title}</div>{hint && <div className="set-row-hint">{hint}</div>}</div>
      <div className="set-row-ctl">{children}</div>
    </div>
  );
}

function EngineCard({ id }: { id: EngineId }) {
  const s = useSettings();
  const cfg = s.engines[id];
  const a = adapterOf(id);
  const [found, setFound] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [, force] = useState(0);

  useEffect(() => {
    setFound(undefined);
    const t = setTimeout(() => invoke<string | null>("which_program", { name: cfg.program || a.defaultProgram }).then(setFound), 300);
    return () => clearTimeout(t);
  }, [cfg.program]);

  const fetchModels = async () => {
    setBusy(true); setMsg("");
    try {
      const program = cfg.program || a.defaultProgram;
      const r = await invoke<{ stdout: string; stderr: string; code: number | null }>("run_capture", { program, args: ["models"], cwd: null, env: null });
      const list = r.stdout.split("\n")
        .map((l) => l.trim())
        .filter((l) => /^[\w./:-]+(\s|$)/.test(l) && !l.startsWith("Fetching"))
        .map((l) => { const [mid, ...rest] = l.split(/\t|\s{2,}/); return { id: mid, label: rest.join(" ").trim() || mid }; })
        .filter((m) => m.id.length > 2);
      if (!list.length) throw new Error(r.stderr || "nenhum modelo retornado");
      cacheModels(id, list);
      setMsg(`${list.length} modelos encontrados`);
      force((n) => n + 1);
    } catch (e) {
      setMsg(`Erro: ${String(e).slice(0, 160)}`);
    } finally { setBusy(false); }
  };

  return (
    <div className={`eng-card ${cfg.enabled ? "" : "off"}`}>
      <div className="eng-head">
        <EngineBadge engine={id} size={30} />
        <div className="eng-title">
          <div className="eng-name">{a.label}</div>
          <div className="eng-blurb">{a.blurb}</div>
        </div>
        <Toggle on={cfg.enabled} onChange={(v) => updateEngine(id, { enabled: v })} />
      </div>
      {cfg.enabled && (
        <div className="eng-body">
          <div className={`eng-status ${found ? "ok" : found === null ? "bad" : ""}`}>
            {found ? <><CheckCircle2 size={13} /> Encontrado em <code>{found}</code></>
              : found === null ? <><XCircle size={13} /> Não encontrado. Instale com <code>{a.installHint}</code></>
              : "Procurando…"}
          </div>
          <label className="set-field">
            <span>Executável</span>
            <input value={cfg.program} placeholder={a.defaultProgram} onChange={(e) => updateEngine(id, { program: e.target.value })} spellCheck={false} />
          </label>
          <div className="set-grid">
            <div className="set-field">
              <span>Modelo padrão</span>
              <Select down wide value={cfg.defaultModel} options={modelOptions({ engine: id })} onChange={(v) => updateEngine(id, { defaultModel: v })} />
            </div>
            <div className="set-field">
              <span>Permissões padrão</span>
              <Select down wide value={cfg.defaultMode} options={modeOptions({ engine: id })} onChange={(v) => updateEngine(id, { defaultMode: v })} />
            </div>
          </div>
          {id === "agy" && (
            <div className="set-inline">
              <button className="btn" disabled={busy} onClick={fetchModels}><RefreshCw size={13} className={busy ? "spin" : ""} /> Buscar modelos do agy</button>
              {msg && <span className="muted">{msg}</span>}
            </div>
          )}
          {(id === "opencode" || id === "codex") && (
            <div className="set-note">A lista de modelos e modos é preenchida sozinha quando você abre a primeira sessão deste agente.</div>
          )}
          <label className="set-field">
            <span>Variáveis de ambiente <em>(uma por linha, ex.: {id === "claude" ? "CLAUDE_CONFIG_DIR=~/.claude-trabalho" : "HTTPS_PROXY=http://127.0.0.1:8080"})</em></span>
            <textarea rows={2} value={cfg.env} spellCheck={false} onChange={(e) => updateEngine(id, { env: e.target.value })} placeholder="CHAVE=valor" />
          </label>
          {id === "claude" && (
            <div className="set-note">Dica: para usar outra conta do Claude, aponte <code>CLAUDE_CONFIG_DIR</code> para outra pasta e faça login nela uma vez com <code>CLAUDE_CONFIG_DIR=… claude</code>.</div>
          )}
        </div>
      )}
    </div>
  );
}

/** Ícone de opção com a letra do agente (C, X, A, O). */
const engineIcon = (e: EngineId) => function EngineIcon({ size = 15 }: { size?: number }) {
  return <EngineBadge engine={e} size={size + 3} />;
};

export function SettingsView({ home, onClose, onAgents }: { home: string; onClose: () => void; onAgents?: () => void }) {
  const s = useSettings();
  const [tab, setTab] = useState<Tab>("geral");
  const enabled = ENGINE_ORDER.filter((e) => s.engines[e].enabled);
  const tabs: { id: Tab; label: string; icon: typeof Bot }[] = [
    { id: "geral", label: "Geral", icon: SlidersHorizontal },
    { id: "agentes", label: "Agentes", icon: Bot },
    { id: "maquinas", label: "Máquinas", icon: Server },
    { id: "aparencia", label: "Aparência", icon: Palette },
  ];

  return (
    <div className="page">
      <nav className="page-nav">
        <div className="page-nav-title">Configurações</div>
        {tabs.map((t) => (
          <button key={t.id} className={`page-tab ${tab === t.id ? "sel" : ""}`} onClick={() => setTab(t.id)}>
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </nav>
      <div className="page-body">
        <button className="icon-btn page-close" title="Fechar (Esc)" onClick={onClose}><X size={17} /></button>
        <div className="page-inner">
          {tab === "geral" && (
            <>
              <h2>Geral</h2>
              <Row title="Agente padrão" hint="Já vem escolhido ao criar uma sessão nova.">
                <Select down value={s.defaultEngine}
                  options={enabled.map((e) => ({ id: e, label: adapterOf(e).label, icon: engineIcon(e) }))}
                  onChange={(v) => updateSettings((x) => ({ ...x, defaultEngine: v as EngineId }))} />
              </Row>
              <Row title="Pasta inicial" hint="Onde o seletor de pasta abre por padrão.">
                <button className="path-pick small" onClick={async () => {
                  const d = await open({ directory: true, defaultPath: s.defaultDir || home });
                  if (typeof d === "string") updateSettings((x) => ({ ...x, defaultDir: d }));
                }}>
                  <FolderOpen size={14} /> <span>{s.defaultDir ? s.defaultDir.replace(home, "~") : "~"}</span>
                </button>
              </Row>
              <Row title="Notificações" hint="Avisa quando uma sessão termina ou pede permissão e o app não está em foco.">
                <Toggle on={s.notifications} onChange={(v) => updateSettings((x) => ({ ...x, notifications: v }))} />
              </Row>
              <Row title="Mostrar raciocínio" hint="Exibe os blocos de raciocínio (recolhidos) na conversa.">
                <Toggle on={s.showThinking} onChange={(v) => updateSettings((x) => ({ ...x, showThinking: v }))} />
              </Row>
            </>
          )}
          {tab === "agentes" && (
            <>
              <h2>Agentes</h2>
              <p className="muted">Cada agente roda o próprio CLI oficial, então MCPs, plugins, skills e logins continuam os mesmos do terminal.</p>
              {onAgents && <button className="btn" style={{ marginBottom: 14 }} onClick={onAgents}><Bot size={14} /> Instalar e entrar nos agentes…</button>}
              {ENGINE_ORDER.map((e) => <EngineCard key={e} id={e} />)}
            </>
          )}
          {tab === "maquinas" && <MachinesSection />}
          {tab === "aparencia" && (
            <>
              <h2>Aparência</h2>
              <Row title="Cor de destaque" hint="Usada em botões, seleção e indicadores.">
                <div className="swatches">
                  {(Object.keys(ACCENTS) as Accent[]).map((k) => (
                    <button key={k} title={ACCENTS[k].label} className={`swatch ${s.accent === k ? "sel" : ""}`}
                      style={{ background: ACCENTS[k].solid }}
                      onClick={() => updateSettings((x) => ({ ...x, accent: k }))} />
                  ))}
                </div>
              </Row>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
