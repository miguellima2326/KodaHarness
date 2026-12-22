import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, X, AlertCircle, GitBranchPlus } from "lucide-react";
import { createWorktree, git } from "../git";
import type { EngineId } from "../types";
import { adapterOf, ENGINE_ORDER, modelOptions, modeOptions } from "../engines";
import { useSettings } from "../settings";
import { EngineBadge } from "./EngineBadge";
import { Select } from "./Select";

export interface NewSessionOpts { engine: EngineId; cwd: string; model: string; permissionMode: string; branch?: string }

export function NewSession({ home, onCreate, onClose }: {
  home: string;
  onCreate: (o: NewSessionOpts) => void;
  onClose: () => void;
}) {
  const settings = useSettings();
  const enabled = ENGINE_ORDER.filter((e) => settings.engines[e].enabled);
  const [engine, setEngine] = useState<EngineId>(enabled.includes(settings.defaultEngine) ? settings.defaultEngine : enabled[0] ?? "claude");
  const [cwd, setCwd] = useState(localStorage.getItem("cockpit.lastDir") || settings.defaultDir || home);
  const cfg = settings.engines[engine];
  const [model, setModel] = useState(cfg.defaultModel);
  const [mode, setMode] = useState(cfg.defaultMode);
  const [found, setFound] = useState<Record<string, string | null>>({});
  const [isRepo, setIsRepo] = useState(false);
  const [wt, setWt] = useState(localStorage.getItem("cockpit.worktree") === "1");
  const [wtName, setWtName] = useState("");
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setIsRepo(false);
    if (cwd) git(cwd, ["rev-parse", "--is-inside-work-tree"]).then((r) => setIsRepo(r.code === 0)).catch(() => {});
  }, [cwd]);

  const submit = async () => {
    localStorage.setItem("cockpit.lastDir", cwd);
    localStorage.setItem("cockpit.worktree", wt ? "1" : "0");
    if (!(wt && isRepo)) return onCreate({ engine, cwd, model, permissionMode: mode });
    setCreating(true);
    setErr("");
    const name = wtName.trim() || `${engine}-${new Date().toISOString().slice(5, 16).replace(/[-T:]/g, "")}`;
    const r = await createWorktree(cwd, name);
    setCreating(false);
    if (!r.ok) return setErr(r.error);
    onCreate({ engine, cwd: r.path, model, permissionMode: mode, branch: r.branch });
  };

  useEffect(() => { setModel(cfg.defaultModel); setMode(cfg.defaultMode); }, [engine]);
  useEffect(() => {
    for (const e of ENGINE_ORDER)
      invoke<string | null>("which_program", { name: settings.engines[e].program || adapterOf(e).defaultProgram })
        .then((p) => setFound((f) => ({ ...f, [e]: p })));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const pick = async () => {
    const d = await open({ directory: true, title: "Pasta do projeto", defaultPath: cwd || undefined });
    if (typeof d === "string") setCwd(d);
  };
  const missing = found[engine] === null;
  const display = home && cwd.startsWith(home) ? "~" + cwd.slice(home.length) : cwd;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <h2>Nova sessão</h2>
          <button className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="field-label">Agente</div>
        <div className="engine-grid">
          {enabled.map((e) => (
            <button key={e} className={`engine-card ${e === engine ? "sel" : ""}`} onClick={() => setEngine(e)}>
              <EngineBadge engine={e} size={26} />
              <span className="engine-card-name">{adapterOf(e).label}</span>
              <span className="engine-card-blurb">{adapterOf(e).blurb}</span>
              {found[e] === null && <span className="engine-card-warn">não instalado</span>}
            </button>
          ))}
        </div>

        <div className="field-label">Pasta do projeto</div>
        <button className="path-pick" onClick={pick}>
          <FolderOpen size={15} /> <span>{display || "Escolher pasta…"}</span>
        </button>

        <div className="row-fields">
          <div>
            <div className="field-label">Modelo</div>
            <Select down wide value={model} options={modelOptions({ engine })} onChange={setModel} />
          </div>
          <div>
            <div className="field-label">Permissões</div>
            <Select down wide value={mode} options={modeOptions({ engine })} onChange={setMode} />
          </div>
        </div>

        {isRepo && (
          <div className={`wt-box ${wt ? "on" : ""}`}>
            <label className="wt-toggle">
              <button type="button" className={`toggle ${wt ? "on" : ""}`} onClick={() => setWt(!wt)}><span /></button>
              <GitBranchPlus size={15} />
              <span>
                <b>Isolar num worktree</b>
                <small>Cria uma cópia do repositório numa branch nova, para este agente não mexer nos arquivos das outras sessões.</small>
              </span>
            </label>
            {wt && (
              <input
                className="input" value={wtName} onChange={(e) => setWtName(e.target.value)}
                placeholder="Nome da branch (opcional), ex.: validacao-email"
              />
            )}
          </div>
        )}
        {err && <div className="notice error"><AlertCircle size={14} /> {err}</div>}

        {missing && (
          <div className="notice error"><AlertCircle size={14} /> Não achei o executável de {adapterOf(engine).label}. Instale com <code>{adapterOf(engine).installHint}</code> ou ajuste o caminho nas Configurações.</div>
        )}

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancelar</button>
          <button
            className="btn primary" disabled={!cwd || creating}
            onClick={submit}
          >
            {creating ? "Criando worktree…" : "Criar sessão"}
          </button>
        </div>
      </div>
    </div>
  );
}
