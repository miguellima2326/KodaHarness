import { abrirFora } from "../abrir";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, X, ListChecks, Plus, Loader2, CheckCircle2, Circle, FileText, ExternalLink, Copy, Play, MessageCircleQuestion, ScanSearch } from "lucide-react";
import type { EngineId, Session } from "../types";
import { ENGINE_ORDER, adapterOf } from "../engines";
import { EngineBadge } from "./EngineBadge";
import { Select } from "./Select";
import { Markdown } from "./Message";
import { projectName } from "./Sidebar";
import { aprovarSpec, lerDoc, lerProjeto, marcarFeatureAtual, raizDoCheckout, type Projeto } from "../sdd";
import { COMANDO_INSTALAR, ROTULO_ETAPA, ROTULO_PASSO, aprovada, outraBranch, proximoPasso, type Feature, type Passo } from "../sdd-logic";
import { remoteDe } from "../remote";
import { abrirNoNavegador } from "../github";

type Doc = "spec.md" | "plan.md" | "tasks.md";
const LINKS = "koda.sdd.links";
const lerLinks = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(LINKS) ?? "{}"); } catch { return {}; } };

/** Tela "Specs" (specs/011): features do Spec Kit, etapa de cada uma e os passos como botões. */
export function SpecsView({ sessoes, home, cwdInicial, onPasso, onAbrir, onInstalar, onClose }: {
  sessoes: Session[];
  home: string;
  cwdInicial?: string;
  onPasso: (raiz: string, passo: Passo, args: string, engine: EngineId, localId?: string) => Promise<string>;
  onAbrir: (localId: string) => void;
  onInstalar: (raiz: string) => boolean;
  onClose: () => void;
}) {
  // Projetos: as pastas das sessões, a mais recente primeiro.
  const pastas = useMemo(() => [...new Set([...sessoes].sort((a, b) => b.updatedMs - a.updatedMs).map((s) => s.cwd))].slice(0, 20), [sessoes]);
  const [cwd, setCwd] = useState(cwdInicial ?? localStorage.getItem("koda.sdd.pasta") ?? pastas[0] ?? "");
  const [raiz, setRaiz] = useState<string | null>(null);
  const [proj, setProj] = useState<Projeto | null>(null);
  const [erro, setErro] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [doc, setDoc] = useState<Doc>("spec.md");
  /** Em janela estreita: a lista ou o documento (specs/022). */
  const [lendo, setLendo] = useState(false);
  const [texto, setTexto] = useState<string | null>(null);
  const [engine, setEngine] = useState<EngineId>((localStorage.getItem("koda.sdd.agente") as EngineId) || "claude");
  const [nova, setNova] = useState(false);
  const [desc, setDesc] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [links, setLinks] = useState(lerLinks);

  useEffect(() => {
    setRaiz(null); setProj(null); setErro(""); setLendo(false);
    if (!cwd) return;
    localStorage.setItem("koda.sdd.pasta", cwd);
    raizDoCheckout(cwd).then((r) => (r ? setRaiz(r) : setErro("Esta pasta não é um repositório git.")));
  }, [cwd]);

  const ler = useCallback(async () => {
    if (!raiz) return;
    const p = await lerProjeto(raiz);
    setProj(p);
    setSel((x) => x ?? p.features.find((f) => f.etapa !== "pronta")?.pasta ?? p.features[0]?.pasta ?? null);
  }, [raiz]);

  // Atualiza sozinho enquanto a tela está aberta: o agente mexe nos arquivos (FR-002).
  useEffect(() => {
    ler();
    if (!raiz) return;
    let remoto = false;
    try { remoto = !!remoteDe(raiz).remote; } catch { /* pasta inválida */ }
    const t = setInterval(ler, remoto ? 15000 : 4000);
    return () => clearInterval(t);
  }, [raiz, ler]);

  const f = proj?.features.find((x) => x.pasta === sel) ?? null;

  useEffect(() => {
    setTexto(null);
    if (!raiz || !f) return;
    const d: Doc = f.tem[doc === "spec.md" ? "spec" : doc === "plan.md" ? "plan" : "tasks"] ? doc : "spec.md";
    lerDoc(raiz, f.pasta, d).then(setTexto);
    // O progresso das tarefas muda o texto também.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raiz, f?.pasta, doc, f?.tarefas.filter((t) => t.feita).length, f?.status, f?.tem.plan, f?.tem.tasks]);

  /** Sessão da feature: a escolhida antes, ou a da mesma pasta que fala dela. */
  const sessaoDe = (x: Feature): Session | undefined => {
    const l = raiz && links[`${raiz}|${x.pasta}`];
    const ligada = l ? sessoes.find((s) => s.localId === l) : undefined;
    if (ligada) return ligada;
    return sessoes
      .filter((s) => raiz && (s.cwd === raiz || s.cwd.startsWith(raiz + "/")))
      .filter((s) => s.branch === x.pasta || s.items.some((i) => (i.kind === "text" || i.kind === "user") && i.text.includes(x.pasta)))
      .sort((a, b) => b.updatedMs - a.updatedMs)[0];
  };

  const passo = async (x: Feature | null, p: Passo, args = "") => {
    if (!raiz) return;
    setEnviando(true); setAviso("");
    try {
      const s = x ? sessaoDe(x) : undefined;
      // Os scripts do Spec Kit acham a feature pelo feature.json, não pela tela: aponta para esta.
      if (x) await marcarFeatureAtual(raiz, x.pasta);
      if (p === "plan" && x && !aprovada(x.status)) await aprovarSpec(raiz, x.pasta).catch(() => {});
      const id = await onPasso(raiz, p, args, s?.engine ?? engine, s?.localId);
      if (x) {
        const m = { ...lerLinks(), [`${raiz}|${x.pasta}`]: id };
        localStorage.setItem(LINKS, JSON.stringify(m));
        setLinks(m);
      }
      setAviso(`${ROTULO_PASSO[p]} enviado para ${s ? `"${s.title}"` : "uma sessão nova"}.`);
      ler();
    } catch (e) {
      setAviso(`Não consegui enviar: ${String(e).replace(/^Error: /, "")}`);
    } finally {
      setEnviando(false);
    }
  };

  const escolherAgente = (e: string) => { setEngine(e as EngineId); localStorage.setItem("koda.sdd.agente", e); };
  const agenteSel = <Select down value={engine} onChange={escolherAgente} options={ENGINE_ORDER.map((e) => ({ id: e, label: adapterOf(e).label }))} />;

  const s = f ? sessaoDe(f) : undefined;
  const ocupada = s?.status === "running";
  const prox = f ? proximoPasso(f) : null;
  const feitas = f?.tarefas.filter((t) => t.feita).length ?? 0;

  return (
    <div className="settings specs-view">
      <header className="chat-head" data-tauri-drag-region>
        <ListChecks size={18} className="cmp-ico" />
        <div className="chat-title"><h1>Specs</h1><div className="chat-sub">Especificar → planejar → tarefas → implementar, com qualquer agente</div></div>
        <Select down value={cwd} onChange={setCwd}
          options={(pastas.includes(cwd) || !cwd ? pastas : [cwd, ...pastas]).map((p) => ({ id: p, label: projectName(p, home) }))} />
        {proj?.specKit && <button className="btn primary sm" onClick={() => { setNova(true); setDesc(""); }}><Plus size={14} /> Nova feature</button>}
        <button className="icon-btn" onClick={onClose}><X size={16} /></button>
      </header>

      {erro ? <div className="hint specs-vazio">{erro}</div>
        : !proj ? <div className="hint specs-vazio"><Loader2 size={14} className="spin" /> Lendo o projeto…</div>
        : !proj.specKit && !proj.features.length ? (
          <div className="specs-vazio specs-instalar">
            <h3>Este projeto ainda não usa SDD</h3>
            <p>O <b>Spec Kit</b> organiza o trabalho em etapas: você descreve a feature, aprova a especificação, o agente planeja, quebra em tarefas e implementa. Cada etapa fica num arquivo em <code>specs/</code>, revisável no PR.</p>
            <p className="faint">A instalação oficial roda no terminal de uma sessão deste projeto (precisa do <code>uv</code>, de <button className="link" onClick={() => abrirNoNavegador("https://docs.astral.sh/uv/")}>docs.astral.sh/uv</button>):</p>
            <pre className="specs-cmd">{COMANDO_INSTALAR}</pre>
            <div className="row-gap">
              <button className="btn primary" onClick={() => { if (raiz && !onInstalar(raiz)) setAviso("Abra uma sessão neste projeto primeiro: a instalação roda no terminal dela."); }}><Play size={14} /> Usar SDD neste projeto</button>
              <button className="btn" onClick={() => navigator.clipboard.writeText(COMANDO_INSTALAR)}><Copy size={14} /> Copiar comando</button>
            </div>
            {aviso && <p className="specs-aviso">{aviso}</p>}
          </div>
        ) : (
          <div className={`specs-body ${lendo && f ? "lendo" : ""}`}>
            <div className="specs-lista">
              {proj.features.length === 0 && <div className="hint">Nenhuma feature ainda. Comece por <b>Nova feature</b>.</div>}
              {proj.features.map((x) => {
                const n = x.tarefas.filter((t) => t.feita).length;
                return (
                  <button key={x.pasta} className={`spec-item ${sel === x.pasta ? "sel" : ""}`} onClick={() => { setSel(x.pasta); setAviso(""); setLendo(true); }}>
                    <span className="spec-num">{x.numero}</span>
                    <span className="spec-nome">{x.titulo ?? x.nome}</span>
                    <span className={`spec-etapa e-${x.etapa}`}>{x.etapa === "tarefas" && x.tarefas.length ? `${n} de ${x.tarefas.length}` : ROTULO_ETAPA[x.etapa]}</span>
                    {x.etapa === "tarefas" && x.tarefas.length > 0 && <span className="spec-barra"><span style={{ width: `${(n / Math.max(1, x.tarefas.length)) * 100}%` }} /></span>}
                  </button>
                );
              })}
            </div>

            {f && (
              <div className="specs-detalhe">
                <button className="btn sm specs-voltar" onClick={() => setLendo(false)}><ArrowLeft size={13} /> Voltar</button>
                <div className="specs-topo">
                  <div className="specs-titulo">
                    <h2>{f.titulo ?? f.nome}</h2>
                    <div className="faint">
                      <code>specs/{f.pasta}</code>
                      {f.status && <> · {f.status}</>}
                    </div>
                  </div>
                </div>

                <div className="specs-acoes">
                  {f.etapa === "spec" && <>
                    <button className="btn" disabled={enviando || ocupada} onClick={() => passo(f, "clarify")}><MessageCircleQuestion size={14} /> Esclarecer</button>
                    <button className="btn primary" disabled={enviando || ocupada} onClick={() => passo(f, "plan")}><CheckCircle2 size={14} /> {aprovada(f.status) ? "Planejar" : "Aprovar e planejar"}</button>
                  </>}
                  {f.etapa === "plano" && <button className="btn primary" disabled={enviando || ocupada} onClick={() => passo(f, "tasks")}><ListChecks size={14} /> Gerar tarefas</button>}
                  {f.etapa === "tarefas" && <button className="btn primary" disabled={enviando || ocupada} onClick={() => passo(f, "implement")}><Play size={14} /> {!f.tarefas.length ? "Implementar" : f.tarefas.length - feitas === 1 ? "Implementar a pendente" : `Implementar as ${f.tarefas.length - feitas} pendentes`}</button>}
                  {(f.etapa === "plano" || f.etapa === "tarefas") && <button className="btn" disabled={enviando || ocupada} onClick={() => passo(f, "analyze")} title="Confere se spec, plano e tarefas batem"><ScanSearch size={14} /> Analisar</button>}
                  {f.etapa === "pronta" && <span className="specs-pronta"><CheckCircle2 size={15} /> Todas as tarefas feitas</span>}
                  {enviando && <Loader2 size={14} className="spin" />}
                  <span className="specs-sessao">
                    {s ? (
                      <button className="link" onClick={() => onAbrir(s.localId)} title="Abrir a sessão desta feature">
                        <EngineBadge engine={s.engine} size={12} /> {s.title}{ocupada ? " · trabalhando…" : ""} <ExternalLink size={11} />
                      </button>
                    ) : prox ? <><span className="faint">Sessão nova com</span> {agenteSel}</> : null}
                  </span>
                </div>
                {aviso && <p className="specs-aviso">{aviso}</p>}
                {outraBranch(proj.branch, f.pasta) && f.etapa !== "pronta" && (
                  <p className="specs-branch">O projeto está na branch <code>{proj.branch}</code>: os passos usam os arquivos desta feature, mas o código vai ser alterado nessa branch. Troque de branch antes, se não for o que você quer.</p>
                )}
                {f.etapa === "spec" && !aprovada(f.status) && <p className="faint specs-dica">Leia a spec abaixo. "Aprovar e planejar" marca a spec como aprovada e pede o plano ao agente; nada avança sozinho.</p>}

                <div className="specs-tabs">
                  {(["spec.md", "plan.md", "tasks.md"] as Doc[]).map((d) => {
                    const tem = f.tem[d === "spec.md" ? "spec" : d === "plan.md" ? "plan" : "tasks"];
                    return (
                      <button key={d} className={`chip ${doc === d ? "sel" : ""}`} disabled={!tem} onClick={() => setDoc(d)}>
                        <FileText size={12} /> {d === "spec.md" ? "Spec" : d === "plan.md" ? "Plano" : `Tarefas${f.tarefas.length ? ` ${feitas}/${f.tarefas.length}` : ""}`}
                      </button>
                    );
                  })}
                  {raiz && <button className="link specs-abrir" onClick={() => { const r = remoteDe(raiz); if (!r.remote) abrirFora(`${r.path}/specs/${f.pasta}/${doc}`).catch(() => {}); }} title="Abrir no editor">Abrir arquivo <ExternalLink size={11} /></button>}
                </div>

                <div className="specs-doc">
                  {doc === "tasks.md" && f.tem.tasks ? (
                    <div className="specs-tarefas">
                      {f.tarefas.map((t) => (
                        <div key={t.id + t.texto} className={`specs-tarefa ${t.feita ? "feita" : ""}`}>
                          {t.feita ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                          <span className="specs-tid">{t.id}</span>
                          <span className="specs-ttxt"><Markdown text={t.texto} /></span>
                          {!t.feita && <button className="btn sm" disabled={enviando || ocupada} onClick={() => passo(f, "implement", `Implemente só a tarefa ${t.id}: ${t.texto}`)}>Implementar só esta</button>}
                        </div>
                      ))}
                    </div>
                  ) : texto == null ? <div className="hint"><Loader2 size={14} className="spin" /></div> : <Markdown text={texto} />}
                </div>
              </div>
            )}
          </div>
        )}

      {nova && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setNova(false)}>
          <div className="modal">
            <div className="modal-head"><h2><Plus size={16} /> Nova feature</h2><button className="icon-btn" onClick={() => setNova(false)}><X size={16} /></button></div>
            <div className="field-label">O que você quer construir?</div>
            <textarea className="input specs-desc" rows={4} autoFocus value={desc} onChange={(e) => setDesc(e.target.value)}
              placeholder="Ex.: exportar os pedidos do mês em CSV, com filtro por status"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && desc.trim()) { setNova(false); passo(null, "specify", desc.trim()); } }} />
            <div className="field-label">Agente</div>
            <div className="specs-agentes">
              {ENGINE_ORDER.map((e) => (
                <button key={e} className={`chip ${engine === e ? "sel" : ""}`} onClick={() => escolherAgente(e)}><EngineBadge engine={e} size={13} /> {adapterOf(e).label}</button>
              ))}
            </div>
            <p className="faint specs-dica">O agente escreve a spec em <code>specs/</code> e cria a branch da feature. Depois você revisa e aprova aqui.</p>
            <div className="modal-foot">
              <button className="btn" onClick={() => setNova(false)}>Cancelar</button>
              <button className="btn primary" disabled={!desc.trim()} onClick={() => { setNova(false); passo(null, "specify", desc.trim()); }}>Especificar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
