import { useEffect, useState } from "react";
import { IssuePicker } from "./IssuePicker";
import { mensagemDaIssue, type IssueVinculada } from "../issue-logic";
import { open } from "@tauri-apps/plugin-dialog";
import { X, AlertCircle, FolderOpen, Columns3, Plus, Laptop, Server, Loader2, Hourglass, CircleDot } from "lucide-react";
import type { EngineId } from "../types";
import { adapterOf, ENGINE_ORDER, modelOptions } from "../engines";
import { useSettings } from "../settings";
import { EngineBadge } from "./EngineBadge";
import { Select } from "./Select";
import { RemoteFolderPicker } from "./RemoteFolderPicker";
import { maquina } from "../remote";
import { juntar, separar } from "../remote-logic";
import { verificarAgentes, type Verificado } from "../agents";
import { pontoDePartida } from "../comparar";
import { MAX_PARTICIPANTES, participantesPadrao, validar, type Participante } from "../comparar-logic";

import { raizDoProjeto } from "../projeto-logic";

export type NovaComparacao = { tarefa: string; raiz: string; origem: string; base: string; participantes: Participante[]; issue?: IssueVinculada; avisar?: boolean };

const MOTIVO: Record<string, string> = {
  "nao-instalado": "não instalado",
  "falta-adaptador": "falta o adaptador",
  "falta-entrar": "falta entrar",
};

/** "Nova comparação" (specs/007, História 1): a mesma tarefa para 2 a 4 agentes. */
export function NewCompare({ home, cwdInicial: aberta, onCreate, onClose, onAgentes }: {
  home: string;
  cwdInicial?: string;
  onCreate: (c: NovaComparacao) => void;
  onClose: () => void;
  onAgentes: () => void;
}) {
  const settings = useSettings();
  // Parte do projeto principal, não do worktree que estiver aberto.
  const cwdInicial = aberta && raizDoProjeto(aberta);
  const maquinas = settings.machines ?? [];
  const [onde, setOnde] = useState(() => (cwdInicial?.startsWith("ssh://") ? cwdInicial.slice(6).split("/")[0] : "local"));
  const m = onde === "local" ? undefined : maquina(onde);
  const [pastaLocal, setPastaLocal] = useState(cwdInicial && !cwdInicial.startsWith("ssh://") ? cwdInicial : localStorage.getItem("cockpit.lastDir") || settings.defaultDir || home);
  const [rpath, setRpath] = useState(cwdInicial?.startsWith("ssh://") ? separar(cwdInicial).path : "");
  const [picker, setPicker] = useState(false);
  const cwd = m ? juntar(m.id, rpath || m.home || "/") : pastaLocal;

  const [tarefa, setTarefa] = useState("");
  const [issue, setIssue] = useState<{ v: IssueVinculada; avisar: boolean } | null>(null);
  const [verIssues, setVerIssues] = useState(false);
  const [etapas, setEtapas] = useState(localStorage.getItem("koda.cmp.etapas") === "1");
  const [situ, setSitu] = useState<Partial<Record<EngineId, Verificado>> | null>(null);
  const [ps, setPs] = useState<Participante[]>([]);
  const [partida, setPartida] = useState<Awaited<ReturnType<typeof pontoDePartida>> | null>(null);
  const [criando, setCriando] = useState(false);

  const prontos = (situ ? ENGINE_ORDER.filter((e) => settings.engines[e].enabled && situ[e]?.estado === "pronto") : []);
  const modeloPadrao = (e: EngineId) => settings.engines[e].defaultModel;

  useEffect(() => {
    setSitu(null);
    verificarAgentes(onde, home).then((r) => setSitu(r)).catch(() => setSitu({}));
  }, [onde]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!situ || ps.length) return;
    const p = participantesPadrao(prontos, Object.fromEntries(prontos.map((e) => [e, modeloPadrao(e)])), etapas);
    setPs(p);
  }, [situ]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setPartida(null);
    pontoDePartida(cwd).then(setPartida).catch(() => setPartida({ erro: "Não consegui ler o repositório." }));
  }, [cwd]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !criando && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, criando]);

  const mudar = (id: string, f: (p: Participante) => Participante) => setPs((l) => l.map((p) => (p.id === id ? f(p) : p)));
  const adicionar = () => {
    const usados = new Set(ps.map((p) => p.engine));
    const e = prontos.find((x) => !usados.has(x)) ?? prontos[0] ?? "claude";
    setPs([...ps, { id: `p${Date.now().toString(36)}`, engine: e, model: modeloPadrao(e) }]);
  };
  const alternarEtapas = (v: boolean) => {
    setEtapas(v);
    localStorage.setItem("koda.cmp.etapas", v ? "1" : "0");
    if (!v) setPs((l) => l.map((p) => ({ ...p, espera: undefined })));
    else if (!ps.some((p) => p.espera)) setPs((l) => l.map((p) => ({ ...p, espera: p.engine === "claude" && l.length > 2 ? true : undefined })));
  };

  const pick = async () => {
    if (m) return setPicker(true);
    const d = await open({ directory: true, title: "Repositório", defaultPath: pastaLocal || undefined });
    if (typeof d === "string") setPastaLocal(d);
  };

  const problema = validar(tarefa, ps) ?? (partida && "erro" in partida ? partida.erro : null) ?? (ps.some((p) => !prontos.includes(p.engine)) ? "Algum participante não está pronto." : null);
  const criar = () => {
    if (problema || !partida || "erro" in partida) return;
    setCriando(true);
    onCreate({ tarefa: tarefa.trim(), raiz: cwd, origem: partida.origem, base: partida.base, participantes: ps, issue: issue?.v, avisar: issue?.avisar });
  };

  const casa = m ? m.home ?? "" : home;
  const base = m ? rpath : pastaLocal;
  const display = casa && base.startsWith(casa) ? "~" + base.slice(casa.length) : base;
  const opcoesAgente = ENGINE_ORDER.filter((e) => settings.engines[e].enabled).map((e) => {
    const v = situ?.[e];
    const pronto = v?.estado === "pronto";
    return { id: e, label: adapterOf(e).label, hint: !situ ? "verificando…" : pronto ? undefined : MOTIVO[v?.estado ?? ""] ?? "indisponível" };
  });

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !criando && onClose()}>
      <div className="modal cmp-modal">
        <div className="modal-head">
          <h2><Columns3 size={16} /> Nova comparação</h2>
          <button className="icon-btn" onClick={onClose} disabled={criando}><X size={16} /></button>
        </div>

        <div className="field-label cmp-tarefa-label">
          <span>Tarefa{issue && <span className="issue-escolhida sm"><CircleDot size={12} /> #{issue.v.numero}<button className="icon-btn sm" title="Não usar issue" onClick={() => { setIssue(null); setTarefa(""); }}><X size={11} /></button></span>}</span>
          {partida && !("erro" in partida) && !issue && <button className="btn sm" onClick={() => setVerIssues(true)}><CircleDot size={12} /> A partir de uma issue</button>}
        </div>
        {verIssues && (
          <IssuePicker cwd={cwd} sessoes={[]} onClose={() => setVerIssues(false)}
            onEscolher={(c, avisar) => {
              setIssue({ v: { numero: c.number, titulo: c.title, url: c.url }, avisar });
              setTarefa(mensagemDaIssue(c)); setVerIssues(false);
            }} />
        )}
        <textarea className="input cmp-tarefa" rows={3} autoFocus value={tarefa} onChange={(e) => setTarefa(e.target.value)}
          placeholder="Ex.: adicione validação de e-mail no formulário de cadastro, com testes"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) criar(); }} />

        {maquinas.length > 0 && (
          <>
            <div className="field-label">Onde rodar</div>
            <Select down wide value={onde} onChange={(v) => { setOnde(v); setRpath(""); setPs([]); }}
              options={[{ id: "local", label: "Este computador", icon: Laptop }, ...maquinas.map((x) => ({ id: x.id, label: x.name, hint: x.target, icon: Server }))]} />
          </>
        )}
        <div className="field-label">Repositório</div>
        <button className="path-pick" onClick={pick}><FolderOpen size={15} /> <span>{display || "Escolher…"}</span></button>
        {partida && "erro" in partida && <div className="notice error cmp-note"><AlertCircle size={13} /> {partida.erro}</div>}
        {partida && !("erro" in partida) && (
          <div className="cmp-partida faint">
            Todos partem de <code>{partida.origem}</code> em <code>{partida.base.slice(0, 7)}</code>.
            {partida.sujo && <b className="cmp-sujo"> Há alterações não commitadas: elas não vão para os worktrees.</b>}
          </div>
        )}

        <div className="cmp-ps-head">
          <span className="field-label">Participantes</span>
          <label className="cmp-etapas" title="Os marcados como em espera só começam quando você chamar, depois de ver os outros">
            <input type="checkbox" checked={etapas} onChange={(e) => alternarEtapas(e.target.checked)} /> Em etapas (economiza o limite)
          </label>
        </div>
        {!situ ? <div className="loading"><Loader2 size={14} className="spin" /> Vendo quais agentes estão prontos…</div> : (
          <div className="cmp-ps">
            {ps.map((p) => {
              const ok = prontos.includes(p.engine);
              return (
                <div key={p.id} className={`cmp-p ${ok ? "" : "bad"}`}>
                  <EngineBadge engine={p.engine} size={18} />
                  <Select down value={p.engine} options={opcoesAgente}
                    onChange={(e) => mudar(p.id, (x) => ({ ...x, engine: e as EngineId, model: modeloPadrao(e as EngineId) }))} />
                  <Select down value={p.model} options={modelOptions({ engine: p.engine })} onChange={(v) => mudar(p.id, (x) => ({ ...x, model: v }))} />
                  {etapas && (
                    <button type="button" className={`btn sm cmp-espera ${p.espera ? "on" : ""}`} title="Em espera: só começa quando você chamar"
                      onClick={() => mudar(p.id, (x) => ({ ...x, espera: x.espera ? undefined : true }))}>
                      <Hourglass size={12} /> {p.espera ? "Em espera" : "Agora"}
                    </button>
                  )}
                  <span className="grow" />
                  {!ok && <span className="cmp-motivo">{opcoesAgente.find((o) => o.id === p.engine)?.hint}</span>}
                  <button className="icon-btn sm" title="Tirar" onClick={() => setPs(ps.filter((x) => x.id !== p.id))}><X size={13} /></button>
                </div>
              );
            })}
            {ps.length < MAX_PARTICIPANTES && <button className="btn sm cmp-add" onClick={adicionar}><Plus size={13} /> Participante</button>}
            {prontos.length < 2 && (
              <div className="notice error cmp-note"><AlertCircle size={13} /> Só {prontos.length} agente pronto aqui.
                <button className="btn sm" onClick={onAgentes}>Agentes prontos?</button></div>
            )}
          </div>
        )}
        <p className="faint cmp-explica">Cada participante ganha um worktree e uma branch próprios, preparados como no projeto, e recebe a mesma tarefa.</p>

        <div className="modal-foot">
          {problema && tarefa && <span className="cmp-problema">{problema}</span>}
          <button className="btn" onClick={onClose} disabled={criando}>Cancelar</button>
          <button className="btn primary" disabled={!!problema || criando} onClick={criar} title="Ctrl+Enter">
            {criando ? <><Loader2 size={13} className="spin" /> Criando…</> : (() => { const n = ps.filter((p) => !p.espera).length; return n === 1 ? "Comparar 1 agente" : `Comparar ${n} agentes`; })()}
          </button>
        </div>
      </div>
      {picker && m && <RemoteFolderPicker m={m} inicio={rpath || m.home || "/"} onClose={() => setPicker(false)} onPick={(p) => { setRpath(p); setPicker(false); }} />}
    </div>
  );
}
