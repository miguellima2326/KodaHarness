import { useEffect, useRef, useState } from "react";
import { IssuePicker } from "./IssuePicker";
import { mensagemDaIssue, nomeDaIssue, type IssueCompleta, type IssueVinculada } from "../issue-logic";
import { open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, X, AlertCircle, GitBranchPlus, Laptop, Server, Wrench, CircleDot } from "lucide-react";
import { createWorktree, git } from "../git";
import type { EngineId, Session } from "../types";
import { adapterOf, ENGINE_ORDER, modelOptions, modeOptions } from "../engines";
import { useSettings } from "../settings";
import { EngineBadge } from "./EngineBadge";
import { Select } from "./Select";
import { RemoteFolderPicker } from "./RemoteFolderPicker";
import { maquina, salvarMaquina } from "../remote";
import { ehRemota, juntar, programaRemoto, separar } from "../remote-logic";
import { pastasRecentes } from "../projeto-logic";
import { carregarPreparacao, raizDoRepo, salvarPreparacao, type PrepCarregada } from "../worktree";
import type { Preparacao } from "../worktree-logic";
import { PrepDialog } from "./PrepDialog";
import { focoNaJanela } from "../foco";

export interface NewSessionOpts { engine: EngineId; cwd: string; model: string; permissionMode: string; branch?: string; prep?: { raiz: string; prep: Preparacao }; issue?: { vinculada: IssueVinculada; mensagem: string; avisar: boolean } }

export function NewSession({ home, pasta, sessoes, onNovoProjeto, onCreate, onAbrirSessao, onClose }: {
  home: string;
  /** Projeto já escolhido (botão "+" dele, ou acabou de ser criado). */
  pasta?: string;
  onNovoProjeto: () => void;
  sessoes: Session[];
  onAbrirSessao: (id: string) => void;
  onCreate: (o: NewSessionOpts) => void;
  onClose: () => void;
}) {
  const settings = useSettings();
  const enabled = ENGINE_ORDER.filter((e) => settings.engines[e].enabled);
  const [engine, setEngine] = useState<EngineId>(enabled.includes(settings.defaultEngine) ? settings.defaultEngine : enabled[0] ?? "claude");
  const [cwdLocal, setCwdLocal] = useState((pasta && !ehRemota(pasta) ? pasta : "") || localStorage.getItem("cockpit.lastDir") || settings.defaultDir || home);
  // Onde rodar: "local" ou o id de uma máquina cadastrada (FR-005).
  const maquinas = settings.machines ?? [];
  const [onde, setOnde] = useState(() => {
    const v = pasta ? (ehRemota(pasta) ? pasta.slice(6).split("/")[0] : "local") : localStorage.getItem("koda.onde") || "local";
    return v === "local" || maquinas.some((m) => m.id === v) ? v : "local";
  });
  const m = onde === "local" ? undefined : maquina(onde);
  const [rpath, setRpath] = useState("");
  const [picker, setPicker] = useState(false);
  const pastaRemota = useRef(pasta && ehRemota(pasta) ? separar(pasta).path : "");
  useEffect(() => { setRpath(m ? pastaRemota.current || m.lastDir || m.home || "/" : ""); pastaRemota.current = ""; }, [onde]); // eslint-disable-line react-hooks/exhaustive-deps
  const cwd = m ? juntar(m.id, rpath || "/") : cwdLocal;
  const cfg = settings.engines[engine];
  const [model, setModel] = useState(cfg.defaultModel);
  const [mode, setMode] = useState(cfg.defaultMode);
  const [found, setFound] = useState<Record<string, string | null>>({});
  const [isRepo, setIsRepo] = useState(false);
  const [wt, setWt] = useState(localStorage.getItem("cockpit.worktree") === "1");
  const [wtName, setWtName] = useState("");
  const [issue, setIssue] = useState<{ c: IssueCompleta; avisar: boolean } | null>(null);
  const [verIssues, setVerIssues] = useState(false);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState("");
  // Preparação do worktree (specs/006): mostrada antes de criar; a sugerida vira a do projeto ao confirmar.
  const [raiz, setRaiz] = useState<string | null>(null);
  const [prepC, setPrepC] = useState<PrepCarregada | null>(null);
  const [prepOn, setPrepOn] = useState(localStorage.getItem("koda.preparar") !== "0");
  const [editPrep, setEditPrep] = useState(false);
  useEffect(() => {
    setRaiz(null); setPrepC(null);
    if (!(isRepo && wt)) return;
    let vivo = true;
    raizDoRepo(cwd).then((r) => {
      if (!vivo || !r) return;
      setRaiz(r);
      carregarPreparacao(r).then((c) => vivo && setPrepC(c)).catch(() => {});
    });
    return () => { vivo = false; };
  }, [cwd, isRepo, wt]);
  const temPrep = !!prepC && (prepC.prep.preparar !== "" || prepC.prep.copiar.length > 0);

  useEffect(() => {
    setIsRepo(false);
    setIssue((i) => { if (i) setWtName(""); return null; });
    if (cwd) git(cwd, ["rev-parse", "--is-inside-work-tree"]).then((r) => setIsRepo(r.code === 0)).catch(() => {});
  }, [cwd]);

  const submit = async () => {
    localStorage.setItem("koda.onde", onde);
    if (m) salvarMaquina({ ...m, lastDir: rpath });
    else localStorage.setItem("cockpit.lastDir", cwd);
    localStorage.setItem("cockpit.worktree", wt ? "1" : "0");
    const iss: NewSessionOpts["issue"] = issue ? {
      vinculada: { numero: issue.c.number, titulo: issue.c.title, url: issue.c.url },
      mensagem: mensagemDaIssue(issue.c), avisar: issue.avisar,
    } : undefined;
    if (!(wt && isRepo)) return onCreate({ engine, cwd, model, permissionMode: mode, issue: iss });
    setCreating(true);
    setErr("");
    const name = wtName.trim() || `${engine}-${new Date().toISOString().slice(5, 16).replace(/[-T:]/g, "")}`;
    const r = await createWorktree(cwd, name);
    setCreating(false);
    if (!r.ok) return setErr(r.error);
    localStorage.setItem("koda.preparar", prepOn ? "1" : "0");
    let prep: NewSessionOpts["prep"];
    if (prepOn && raiz && prepC && temPrep) {
      if (prepC.origem === "sugerida") await salvarPreparacao(raiz, prepC.prep, false).catch(() => {});
      prep = { raiz, prep: prepC.prep };
    }
    onCreate({ engine, cwd: r.path, model, permissionMode: mode, branch: r.branch, prep, issue: iss });
  };

  useEffect(() => { setModel(cfg.defaultModel); setMode(cfg.defaultMode); }, [engine]);
  useEffect(() => {
    setFound({});
    for (const e of ENGINE_ORDER) {
      const prog = settings.engines[e].program || adapterOf(e).defaultProgram;
      if (m) {
        // Na máquina remota vale o que o último teste encontrou lá (FR-013).
        const r = programaRemoto(prog, m.bins ?? {});
        setFound((f) => ({ ...f, [e]: r.instalado ? r.programa : null }));
      } else {
        invoke<string | null>("which_program", { name: prog }).then((p) => setFound((f) => ({ ...f, [e]: p })));
      }
    }
  }, [onde]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const pick = async () => {
    if (m) return setPicker(true);
    const d = await open({ directory: true, title: "Pasta do projeto", defaultPath: cwdLocal || undefined });
    if (typeof d === "string") setCwdLocal(d);
  };
  const missing = found[engine] === null;
  const recentes = pastasRecentes(sessoes, settings.sidebar?.projetos ?? [], 12)
    .filter((r) => (m ? r.startsWith(`ssh://${m.id}/`) : !ehRemota(r)))
    .map((r) => (m ? separar(r).path : r))
    .slice(0, 5);
  const escolher = (p: string) => (m ? setRpath(p) : setCwdLocal(p));

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" tabIndex={-1} ref={focoNaJanela}>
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

        {maquinas.length > 0 && (
          <>
            <div className="field-label">Onde rodar</div>
            <Select down wide value={onde} onChange={setOnde}
              options={[{ id: "local", label: "Este computador", icon: Laptop },
                ...maquinas.map((x) => ({ id: x.id, label: x.name, hint: x.target, icon: Server }))]} />
            {m && !m.testedAt && <div className="notice error" style={{ marginTop: 8 }}><AlertCircle size={13} /> Teste esta máquina em Configurações → Máquinas antes de usar.</div>}
          </>
        )}

        <div className="field-label">Pasta do projeto{m ? ` em ${m.name}` : ""}</div>
        <div className="campo-pasta">
          <input
            className="input campo mono" value={m ? rpath : cwdLocal} placeholder="Caminho da pasta"
            onChange={(e) => escolher(e.target.value.startsWith("~") ? e.target.value.replace("~", m ? m.home ?? "~" : home) : e.target.value)}
          />
          <button className="btn" title="Escolher pasta…" onClick={pick}><FolderOpen size={15} /></button>
        </div>
        <div className="recentes">
          {recentes.map((r) => (
            <button key={r} className={`chip ${(m ? rpath : cwdLocal) === r ? "sel" : ""}`} title={r} onClick={() => escolher(r)}>{r.split(/[\\/]/).filter(Boolean).pop() ?? r}</button>
          ))}
          {!m && <button className="btn-link" onClick={onNovoProjeto}>+ Novo projeto</button>}
        </div>

        {isRepo && (
          <div className="issue-pick-row">
            {issue ? (
              <span className="issue-escolhida" title={issue.c.url}>
                <CircleDot size={13} /> <b>#{issue.c.number}</b> {issue.c.title}
                <button className="icon-btn sm" title="Não usar issue" onClick={() => { setIssue(null); setWtName(""); }}><X size={12} /></button>
              </span>
            ) : null}
            {issue ? (
              <small className="faint issue-dica">A issue vai pronta na caixa de mensagem: revise e envie.</small>
            ) : (
              <button className="btn sm" onClick={() => setVerIssues(true)}><CircleDot size={13} /> A partir de uma issue</button>
            )}
          </div>
        )}
        {verIssues && (
          <IssuePicker cwd={cwd} sessoes={sessoes}
            onAbrirSessao={(id) => { setVerIssues(false); onAbrirSessao(id); }}
            onClose={() => setVerIssues(false)}
            onEscolher={(c, avisar) => {
              setIssue({ c, avisar }); setVerIssues(false);
              setWt(true); setWtName(nomeDaIssue(c.number, c.title));
            }} />
        )}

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
            {wt && raiz && (
              <div className="wt-prep">
                <label className="wt-prep-on">
                  <input type="checkbox" checked={prepOn && temPrep} disabled={!temPrep} onChange={(e) => setPrepOn(e.target.checked)} />
                  <Wrench size={13} />
                  {!prepC ? <span className="faint">Olhando o projeto…</span> : temPrep ? (
                    <span>
                      Preparar:{prepC.prep.copiar.length > 0 && <> copiar <code>{prepC.prep.copiar.join(" ")}</code></>}
                      {prepC.prep.preparar && <>{prepC.prep.copiar.length > 0 ? " e" : ""} rodar <code>{prepC.prep.preparar}</code></>}
                      {prepC.origem === "sugerida" && <small> (sugerido pelos arquivos do projeto; confira)</small>}
                    </span>
                  ) : <span className="faint">Sem preparação configurada.</span>}
                </label>
                <button type="button" className="btn sm" onClick={() => setEditPrep(true)}>Editar</button>
              </div>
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
      {editPrep && raiz && (
        <PrepDialog raiz={raiz} nome={raiz.split("/").pop() || raiz} onClose={() => setEditPrep(false)}
          onSalvo={(p: Preparacao) => setPrepC((c) => ({ prep: p, origem: "koda", sugerida: c?.sugerida ?? p }))} />
      )}
      {picker && m && <RemoteFolderPicker m={m} inicio={rpath} onClose={() => setPicker(false)} onPick={(p) => { setRpath(p); setPicker(false); }} />}
    </div>
  );
}
