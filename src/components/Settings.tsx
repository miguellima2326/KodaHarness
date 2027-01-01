import { useEscPorCima } from "../layout";
import { CelularSettings } from "./Celular";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { X, SlidersHorizontal, Bot, Palette, CheckCircle2, XCircle, RefreshCw, FolderOpen, Server, Smartphone } from "lucide-react";
import type { EngineId } from "../types";
import { adapterOf, ENGINE_ORDER, modelOptions, modeOptions } from "../engines";
import { cacheModels, updateEngine, updateSettings, useSettings } from "../settings";
import { AparenciaPrefs } from "./Aparencia";
import { EngineBadge } from "./EngineBadge";
import { MachinesSection } from "./Machines";
import { Select } from "./Select";
import { PREFS_PADRAO, type PrefsAviso } from "../notify-logic";
import { testarAviso } from "../notify";
import { procurar, trocarCanal, ultimaVerificacao, useAtualizacao } from "../atualizacao";
import { textoDaVerificacao, type Canal } from "../atualizacao-logic";

type Tab = "geral" | "agentes" | "maquinas" | "aparencia" | "celular";

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} role="switch" aria-checked={on}><span /></button>;
}

const TIPOS: { id: keyof PrefsAviso; label: string }[] = [
  { id: "permission", label: "Pediu permissão" },
  { id: "question", label: "Fez uma pergunta" },
  { id: "done", label: "Terminou" },
  { id: "error", label: "Deu erro" },
  { id: "connection", label: "Conexão caiu" },
];

/** Tipos de aviso, som, tarefas rápidas e teste (specs/004, História 2). */
/** Barra lateral: período e projetos escondidos (specs/005). */
function SidebarPrefs({ home }: { home: string }) {
  const s = useSettings();
  const sb = s.sidebar ?? {};
  const esc = sb.escondidos ?? [];
  const set = (patch: Partial<NonNullable<typeof s.sidebar>>) => updateSettings((x) => ({ ...x, sidebar: { ...(x.sidebar ?? {}), ...patch } }));
  const nome = (cwd: string) => (cwd === home ? "~" : cwd.replace(/^ssh:\/\/[^/]+/, "").split(/[\\/]/).filter(Boolean).pop() ?? cwd);
  return (
    <>
      <Row title="Sessões na barra lateral" hint="Mostra só as recentes; as mais antigas ficam em &quot;Ver mais antigas&quot; e sempre aparecem na busca.">
        <Select down value={String(sb.dias ?? 7)} onChange={(v) => set({ dias: Number(v) })} options={[
          { id: "3", label: "Últimos 3 dias" }, { id: "7", label: "Últimos 7 dias" }, { id: "30", label: "Últimos 30 dias" }, { id: "0", label: "Todas" },
        ]} />
      </Row>
      <Row title="Projetos escondidos" hint={esc.length ? "Escondidos pela barra lateral. Continuam aparecendo na busca." : "Nenhum. Para esconder, passe o mouse sobre um projeto na barra lateral."}>
        <div className="hidden-list">
          {esc.map((cwd) => (
            <span key={cwd} className="hidden-item" title={cwd}>
              {nome(cwd)}
              <button className="link" onClick={() => set({ escondidos: esc.filter((c) => c !== cwd) })}>Mostrar</button>
            </span>
          ))}
        </div>
      </Row>
    </>
  );
}

function NotifyPrefs() {
  const s = useSettings();
  const p = { ...PREFS_PADRAO, ...(s.notify ?? {}) };
  const set = (k: keyof PrefsAviso, v: boolean | number) => updateSettings((x) => ({ ...x, notify: { ...PREFS_PADRAO, ...(x.notify ?? {}), [k]: v } }));
  const [teste, setTeste] = useState<"" | "ok" | "bloqueado">("");
  return (
    <>
      <Row title="Avisar quando" hint="Permissão e pergunta deixam a sessão parada esperando você.">
        <div className="notif-chips">
          {TIPOS.map((t) => (
            <button key={t.id} className={`chip ${p[t.id] ? "on" : ""}`} onClick={() => set(t.id, !p[t.id])} aria-pressed={!!p[t.id]}>{t.label}</button>
          ))}
        </div>
      </Row>
      <Row title="Som" hint="Um toque curto; diferente para &quot;esperando você&quot; e &quot;terminou&quot;.">
        <Toggle on={p.sound} onChange={(v) => set("sound", v)} />
      </Row>
      <Row title="Não avisar tarefas rápidas" hint="Pula o aviso de &quot;terminou&quot; quando a tarefa leva menos que isso. Permissões e perguntas sempre avisam.">
        <Select down value={String(p.minSeconds)} onChange={(v) => set("minSeconds", Number(v))} options={[
          { id: "0", label: "Avisar sempre" }, { id: "15", label: "Menos de 15 s" }, { id: "30", label: "Menos de 30 s" },
          { id: "60", label: "Menos de 1 min" }, { id: "120", label: "Menos de 2 min" },
        ]} />
      </Row>
      <Row title="Testar aviso" hint={teste === "bloqueado" ? "O sistema está bloqueando os avisos do Koda. Libere nas configurações de notificação do sistema." : teste === "ok" ? "Enviado. Se não apareceu, confira o modo Não perturbe do sistema." : "Mostra um aviso de exemplo."}>
        <button className="btn sm" onClick={async () => setTeste((await testarAviso(p.sound)) ? "ok" : "bloqueado")}>Testar</button>
      </Row>
    </>
  );
}

export function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-txt"><div className="set-row-title">{title}</div>{hint && <div className="set-row-hint">{hint}</div>}</div>
      <div className="set-row-ctl">{children}</div>
    </div>
  );
}

/** Versão, canal e verificação do próprio Koda (specs/021, Histórias 2 e 4). */
function AtualizacaoPrefs() {
  const s = useSettings();
  const e = useAtualizacao();
  const canal = s.atualizacao?.canal ?? "estavel";
  const presa = e.fase === "instalando" || e.fase === "procurando";
  const sem = e.info?.modo === "nao";
  return (
    <>
      <Row title={`Versão ${e.info?.versao ?? "…"}`} hint={textoDaVerificacao(e, ultimaVerificacao())}>
        <button className="btn sm" disabled={presa || sem || !e.info} onClick={() => procurar(true)}>
          <RefreshCw size={12} className={e.fase === "procurando" ? "spin" : ""} /> Procurar atualização
        </button>
      </Row>
      {!sem && (
        <>
          <Row title="Canal de atualização" hint={canal === "devel" && e.info?.tipo === "app"
            ? "No macOS só saem versões estáveis: neste canal não há o que baixar."
            : "Estável recebe só os lançamentos. Devel recebe cada mudança assim que entra, e pode ter defeitos."}>
            <Select down value={canal} onChange={(v) => trocarCanal(v as Canal)} options={[
              { id: "estavel", label: "Estável" }, { id: "devel", label: "Devel" },
            ]} />
          </Row>
          <Row title="Procurar sozinho" hint="Ao abrir e a cada 4 horas. Nada é instalado sem você clicar.">
            <Toggle on={s.atualizacao?.automatica !== false} onChange={(v) => updateSettings((x) => ({ ...x, atualizacao: { ...(x.atualizacao ?? {}), automatica: v } }))} />
          </Row>
        </>
      )}
    </>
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
  useEscPorCima(true, onClose);
  const enabled = ENGINE_ORDER.filter((e) => s.engines[e].enabled);
  const tabs: { id: Tab; label: string; icon: typeof Bot }[] = [
    { id: "geral", label: "Geral", icon: SlidersHorizontal },
    { id: "agentes", label: "Agentes", icon: Bot },
    { id: "maquinas", label: "Máquinas", icon: Server },
    { id: "celular", label: "Celular", icon: Smartphone },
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
              <Row title="Notificações" hint="Avisos do sistema quando uma sessão termina, espera você ou dá erro e você não está olhando para ela. Clicar no aviso abre a sessão.">
                <Toggle on={s.notifications} onChange={(v) => updateSettings((x) => ({ ...x, notifications: v }))} />
              </Row>
              {s.notifications && <NotifyPrefs />}
              <SidebarPrefs home={home} />
              <Row title="Copiar ao selecionar" hint="Selecionar um texto da conversa já copia, como no terminal.">
                <Toggle on={s.copiarAoSelecionar !== false} onChange={(v) => updateSettings((x) => ({ ...x, copiarAoSelecionar: v }))} />
              </Row>
              <Row title="Resumo ao voltar" hint="Deixa pronto um resumo de onde a conversa parou enquanto você está longe dela. Só no Claude; gasta um pouco do seu limite, no máximo uma vez por resposta.">
                <Toggle on={s.recap !== false} onChange={(v) => updateSettings((x) => ({ ...x, recap: v }))} />
              </Row>
              <Row title="Aviso de tarefa nova" hint="Ao voltar a uma conversa grande, lembra que recomeçar economiza tokens.">
                <Toggle on={s.avisoTarefaNova !== false} onChange={(v) => updateSettings((x) => ({ ...x, avisoTarefaNova: v }))} />
              </Row>
              <Row title="Mostrar raciocínio" hint="Exibe os blocos de raciocínio (recolhidos) na conversa.">
                <Toggle on={s.showThinking} onChange={(v) => updateSettings((x) => ({ ...x, showThinking: v }))} />
              </Row>
              <AtualizacaoPrefs />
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
          {tab === "celular" && <CelularSettings />}
          {tab === "aparencia" && <><h2>Aparência</h2><AparenciaPrefs /></>}
        </div>
      </div>
    </div>
  );
}
