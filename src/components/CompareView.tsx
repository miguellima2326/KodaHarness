import { useEffect, useMemo, useRef, useState } from "react";
import {
  Columns3, X, Trophy, FileDiff, MessageSquare, FlaskConical, Loader2, Check, AlertCircle, Hourglass, Play,
  GitPullRequest, ArrowDownToLine, Trash2, GitCompareArrows, Send, ShieldQuestion,
} from "lucide-react";
import type { Session } from "../types";
import { adapterOf } from "../engines";
import { EngineBadge } from "./EngineBadge";
import { DiffView } from "./Code";
import { Select } from "./Select";
import { OpenPrDialog } from "./OpenPrDialog";
import { parseUnified } from "../git";
import { ghEstado } from "../github";
import { descreverPermissao } from "../notify-logic";
import { ehPerguntaComOpcoes } from "../pergunta-logic";
import { rodarComando } from "../worktree";
import { descartarWorktree, diffEntre, mudarComparacao, resumoDoParticipante, trazerAlteracoes } from "../comparar";
import {
  ROTULO_ESTADO, duracao, estadoDe, separarDiff, textoReferencia, tituloDaComparacao, todosPararam, ultimaResposta,
  type Comparacao, type Estado, type Numstat, type Participante,
} from "../comparar-logic";
import { pastaParaExibir } from "../remote";
import { fmtCusto, fmtTokens, temDados, totalTokens } from "../gasto-logic";

type Resumo = Numstat & { tree: string };
type Teste = { rodando: boolean; code?: number; saida?: string };
type DiffAberto = { titulo: string; texto: string; cwd: string; de?: Participante };

const nomeP = (p: Participante) => adapterOf(p.engine).label;

/** Tela da comparação (specs/007, Histórias 2 e 3): uma coluna por participante. */
export function CompareView({ c, sessoes, home, onAbrir, onAnswer, onSend, onChamar, onAviso, onFechar }: {
  c: Comparacao;
  sessoes: Session[];
  home: string;
  onAbrir: (localId: string) => void;
  onAnswer: (localId: string, requestId: string, choice: "allow" | "always" | "deny") => void;
  onSend: (localId: string, text: string) => void;
  onChamar: (p: Participante) => void;
  onAviso: (texto: string, tom: "info" | "error") => void;
  onFechar: () => void;
}) {
  const sessaoDe = (p: Participante) => (p.cwd ? sessoes.filter((s) => s.cwd === p.cwd).sort((a, b) => b.updatedMs - a.updatedMs)[0] : undefined);
  const estados = c.participantes.map((p) => estadoDe(p, sessaoDe(p)));
  const [resumos, setResumos] = useState<Record<string, Resumo | { erro: string }>>({});
  const [testes, setTestes] = useState<Record<string, Teste>>({});
  const [cmdTestes, setCmdTestes] = useState(c.testes ?? "");
  const [pedirTestes, setPedirTestes] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffAberto | null>(null);
  const [vencedor, setVencedor] = useState<Participante | null>(null);
  const [, tick] = useState(0);

  // Atualiza os números de cada participante: quando o estado muda e, enquanto trabalham, a cada 6 s.
  const chave = estados.join(",") + c.participantes.map((p) => p.cwd ?? "").join(",");
  const trabalhando = estados.some((e) => e === "trabalhando" || e === "preparando");
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  useEffect(() => {
    const atualizar = () => {
      for (const p of c.participantes) {
        if (!p.cwd) continue;
        resumoDoParticipante(p.cwd, c.base)
          .then((r) => vivo.current && setResumos((x) => ({ ...x, [p.id]: r })))
          .catch((e) => vivo.current && setResumos((x) => ({ ...x, [p.id]: { erro: String(e).replace(/^Error: /, "") } })));
      }
    };
    atualizar();
    if (!trabalhando) return;
    const t = setInterval(() => { atualizar(); tick((x) => x + 1); }, 6000);
    return () => clearInterval(t);
  }, [chave, trabalhando]); // eslint-disable-line react-hooks/exhaustive-deps

  const rodarTestes = async (p: Participante, cmd: string) => {
    if (!p.cwd) return;
    setTestes((x) => ({ ...x, [p.id]: { rodando: true } }));
    const r = await rodarComando(p.cwd, cmd);
    const saida = (r.stdout + (r.stderr ? "\n" + r.stderr : "")).trim().split("\n").slice(-40).join("\n");
    setTestes((x) => ({ ...x, [p.id]: { rodando: false, code: r.code, saida } }));
  };
  const testarTodos = (cmd: string) => {
    if (cmd !== c.testes) mudarComparacao(c.id, (x) => ({ ...x, testes: cmd }));
    for (const p of c.participantes) if (p.cwd) rodarTestes(p, cmd);
  };
  const pedirOuTestar = (alvo: string) => (cmdTestes.trim() ? (alvo === "*" ? testarTodos(cmdTestes) : rodarTestes(c.participantes.find((p) => p.id === alvo)!, cmdTestes)) : setPedirTestes(alvo));

  const abrirDiff = async (p: Participante, contra?: Participante) => {
    const r = resumos[p.id];
    if (!p.cwd || !r || "erro" in r) return;
    try {
      if (contra) {
        const r2 = resumos[contra.id];
        if (!r2 || "erro" in r2) return;
        setDiff({ titulo: `${nomeP(contra)} → ${nomeP(p)}`, texto: await diffEntre(p.cwd, r2.tree, r.tree), cwd: p.cwd });
      } else {
        setDiff({ titulo: `Alterações de ${nomeP(p)}`, texto: await diffEntre(p.cwd, c.base, r.tree), cwd: p.cwd, de: p });
      }
    } catch (e) {
      onAviso(`Não consegui montar o diff: ${String(e).replace(/^Error: /, "")}`, "error");
    }
  };

  // Gasto de cada participante e o total da comparação (specs/008).
  const gastos = c.participantes.map((p) => sessaoDe(p)?.gasto).filter((g) => temDados(g));
  const totalT = gastos.reduce((a, g) => a + totalTokens(g!), 0);
  const comCusto = gastos.filter((g) => g!.custo != null);
  const totalC = comCusto.reduce((a, g) => a + g!.custo!, 0);

  const nomesRepetidos = c.participantes.filter((p, i, l) => l.findIndex((x) => x.engine === p.engine) !== i).length > 0;
  const titulo = (p: Participante) => nomeP(p) + (nomesRepetidos && c.participantes.filter((x) => x.engine === p.engine).length > 1 ? ` · ${p.model || "padrão"}` : "");

  // Em janela estreita, um agente por vez (specs/022); começa por quem espera a pessoa.
  const [aba, setAba] = useState<string>();
  const naAba = c.participantes.find((p) => p.id === aba)?.id ?? c.participantes[Math.max(0, estados.indexOf("esperando"))]?.id;

  return (
    <div className="cmp-view">
      <header className="chat-head cmp-head" data-tauri-drag-region>
        <Columns3 size={20} className="cmp-ico" />
        <div className="chat-title">
          <h1 title={c.tarefa}>{tituloDaComparacao(c)}</h1>
          <div className="chat-sub">
            Comparação · {pastaParaExibir(c.raiz, home)} · a partir de <code>{c.origem}</code> <code>{c.base.slice(0, 7)}</code>
            {todosPararam(estados) && <span className="cmp-fim"><Check size={12} /> todos terminaram</span>}
            {totalT > 0 && <span className="cmp-gasto-total" title="Soma do que os agentes informaram">· {fmtTokens(totalT)} tokens{comCusto.length > 0 && <> · {fmtCusto(totalC)}{comCusto.length < gastos.length ? " (só de quem informa custo)" : ""}</>}</span>}
          </div>
        </div>
        <button className="btn sm" onClick={() => pedirOuTestar("*")} title={cmdTestes ? `Rodar ${cmdTestes} em todos` : "Rodar os testes em todos"}><FlaskConical size={13} /> Testar todos</button>
        <button className="icon-btn" title="Fechar comparação (as sessões continuam)" onClick={onFechar}><X size={16} /></button>
      </header>

      <div className="cmp-abas" role="tablist" aria-label="Agentes">
        {c.participantes.map((p, i) => (
          <button key={p.id} role="tab" aria-selected={p.id === naAba} className={`cmp-aba ${p.id === naAba ? "sel" : ""}`} onClick={() => setAba(p.id)}>
            <EngineBadge engine={p.engine} size={14} /> <span>{titulo(p)}</span>
            <span className={`cmp-pill est-${estados[i]}`}>{c.vencedor === p.id && <Trophy size={11} />}{ROTULO_ESTADO[estados[i]]}</span>
          </button>
        ))}
      </div>
      <div className="cmp-cols">
        {c.participantes.map((p, i) => {
          const s = sessaoDe(p);
          const e: Estado = estados[i];
          const r = resumos[p.id];
          const t = testes[p.id];
          const pend = s?.items.filter((it) => it.kind === "permission" && !it.resolved) ?? [];
          const inicio = s?.items.length ? c.criadaMs : 0;
          const fim = e === "terminou" || e === "erro" ? s?.updatedMs ?? Date.now() : Date.now();
          const venceu = c.vencedor === p.id;
          return (
            <section key={p.id} className={`cmp-col est-${e} ${venceu ? "venceu" : ""} ${p.id === naAba ? "na-aba" : ""}`}>
              <div className="cmp-col-head">
                <EngineBadge engine={p.engine} size={18} />
                <div className="cmp-col-nome">
                  <b>{titulo(p)}</b>
                  <small title={p.branch}>{p.model || "modelo padrão"}{p.branch ? ` · ${p.branch}` : ""}</small>
                </div>
                {venceu && <Trophy size={15} className="cmp-trofeu" />}
              </div>
              <div className="cmp-estado">
                <span className={`cmp-pill est-${e}`}>
                  {(e === "trabalhando" || e === "preparando" || e === "criando" || e === "novo") && <Loader2 size={11} className="spin" />}
                  {e === "espera" && <Hourglass size={11} />}
                  {ROTULO_ESTADO[e]}
                </span>
                <span className="faint">
                  {s?.gasto && temDados(s.gasto) && <span className="cmp-gasto" title="Tokens e custo informados pelo agente">{fmtTokens(totalTokens(s.gasto))} tok{s.gasto.custo != null ? ` · ${fmtCusto(s.gasto.custo)}` : ""} · </span>}
                  {inicio > 0 && duracao(fim - inicio)}
                </span>
              </div>

              {e === "removido" ? (
                <p className="faint cmp-esperando">O worktree deste participante foi removido{p.branch ? <> (a branch <code>{p.branch}</code> fica guardada se não entrou em outra)</> : ""}.</p>
              ) : e === "espera" ? (
                <div className="cmp-esperando">
                  <p className="faint">Em espera para economizar o limite. Chame depois de ver os outros.</p>
                  <button className="btn sm primary" onClick={() => onChamar(p)}><Play size={12} /> Chamar {nomeP(p)}</button>
                </div>
              ) : (
                <>
                  {p.erro && <div className="notice error cmp-note"><AlertCircle size={13} /> {p.erro}</div>}
                  {pend.map((it) => it.kind === "permission" && s && (
                    <div key={it.requestId} className="cmp-perm">
                      <span className="cmp-perm-txt"><ShieldQuestion size={13} /> {descreverPermissao(it.toolName, it.input)}</span>
                      <span className="cmp-perm-acts">
                        {ehPerguntaComOpcoes(it.toolName) ? (
                          <button className="btn sm primary" onClick={() => onAbrir(s.localId)}>Responder</button>
                        ) : <>
                          <button className="btn sm primary" onClick={() => onAnswer(s.localId, it.requestId, "allow")}>Permitir</button>
                          <button className="btn sm" onClick={() => onAnswer(s.localId, it.requestId, "deny")}>Negar</button>
                        </>}
                      </span>
                    </div>
                  ))}
                  <div className="cmp-num">
                    {!r ? <span className="faint">{p.cwd ? "Lendo alterações…" : "—"}</span>
                      : "erro" in r ? <span className="faint" title={r.erro}>Não consegui ler as alterações</span>
                      : r.arquivos.length === 0 ? <span className="faint">Nenhuma alteração ainda</span>
                      : <><b>{r.arquivos.length} {r.arquivos.length === 1 ? "arquivo" : "arquivos"}</b> <span className="add">+{r.add}</span> <span className="del">−{r.del}</span></>}
                  </div>
                  {r && !("erro" in r) && r.arquivos.length > 0 && (
                    <ul className="cmp-files">
                      {r.arquivos.slice(0, 6).map((f) => <li key={f.path} title={f.path}><span>{f.path}</span> <small className="add">+{f.add}</small> <small className="del">−{f.del}</small></li>)}
                      {r.arquivos.length > 6 && <li className="faint">e mais {r.arquivos.length - 6}</li>}
                    </ul>
                  )}
                  {s && ultimaResposta(s.items) && <p className="cmp-resp">{ultimaResposta(s.items)}</p>}
                  {t && (
                    <details className={`cmp-teste ${t.rodando ? "" : t.code === 0 ? "ok" : "err"}`}>
                      <summary>{t.rodando ? <><Loader2 size={12} className="spin" /> Testando…</> : t.code === 0 ? <><Check size={12} /> Testes passaram</> : <><AlertCircle size={12} /> Testes falharam (código {t.code})</>}</summary>
                      {t.saida && <pre>{t.saida}</pre>}
                    </details>
                  )}
                  <div className="cmp-acts">
                    {s && <button className="btn sm" onClick={() => onAbrir(s.localId)} title="Abrir a conversa (terminal, Rodar, alterações)"><MessageSquare size={12} /> Conversa</button>}
                    <button className="btn sm" disabled={!r || "erro" in r || r.arquivos.length === 0} onClick={() => abrirDiff(p)}><FileDiff size={12} /> Diff</button>
                    <button className="btn sm" disabled={!p.cwd || t?.rodando} onClick={() => pedirOuTestar(p.id)}><FlaskConical size={12} /> Testar</button>
                    {c.participantes.length > 1 && r && !("erro" in r) && r.arquivos.length > 0 && (
                      <Select down value="" title="Comparar com outro participante"
                        options={[{ id: "", label: "Comparar com…", icon: GitCompareArrows }, ...c.participantes.filter((x) => x.id !== p.id && resumos[x.id] && !("erro" in resumos[x.id])).map((x) => ({ id: x.id, label: titulo(x) }))]}
                        onChange={(id) => { const o = c.participantes.find((x) => x.id === id); if (o) abrirDiff(p, o); }} />
                    )}
                  </div>
                  <button className={`btn sm cmp-escolher ${venceu ? "primary" : ""}`} disabled={!r || "erro" in r || r.arquivos.length === 0 || e === "trabalhando"}
                    title={e === "trabalhando" ? "Espere ele terminar" : "Ficar com o resultado deste"} onClick={() => setVencedor(p)}>
                    <Trophy size={12} /> {venceu ? "Vencedor" : "Escolher este"}
                  </button>
                </>
              )}
            </section>
          );
        })}
      </div>

      {pedirTestes !== null && (
        <div className="overlay" onMouseDown={(ev) => ev.target === ev.currentTarget && setPedirTestes(null)}>
          <div className="modal cmp-testes-modal">
            <div className="modal-head"><h2><FlaskConical size={16} /> Comando de testes</h2><button className="icon-btn" onClick={() => setPedirTestes(null)}><X size={16} /></button></div>
            <p className="faint">Roda na pasta de cada participante. Fica guardado nesta comparação.</p>
            <input className="input mono" autoFocus value={cmdTestes} onChange={(ev) => setCmdTestes(ev.target.value)} placeholder="pnpm test"
              onKeyDown={(ev) => { if (ev.key === "Enter" && cmdTestes.trim()) { const a = pedirTestes; setPedirTestes(null); if (a === "*") testarTodos(cmdTestes.trim()); else { mudarComparacao(c.id, (x) => ({ ...x, testes: cmdTestes.trim() })); rodarTestes(c.participantes.find((x) => x.id === a)!, cmdTestes.trim()); } } }} />
            <div className="modal-foot">
              <button className="btn" onClick={() => setPedirTestes(null)}>Cancelar</button>
              <button className="btn primary" disabled={!cmdTestes.trim()} onClick={() => { const a = pedirTestes; setPedirTestes(null); if (a === "*") testarTodos(cmdTestes.trim()); else { mudarComparacao(c.id, (x) => ({ ...x, testes: cmdTestes.trim() })); rodarTestes(c.participantes.find((x) => x.id === a)!, cmdTestes.trim()); } }}>Testar</button>
            </div>
          </div>
        </div>
      )}

      {diff && (
        <DiffModal d={diff} outros={diff.de ? c.participantes.filter((x) => x.id !== diff.de!.id && sessaoDe(x)) : []} titulo={titulo}
          onClose={() => setDiff(null)}
          onEnviar={(para, pedido) => {
            const s = sessaoDe(para);
            if (!s || !diff.de) return;
            onSend(s.localId, textoReferencia(nomeP(diff.de), diff.texto, pedido));
            onAviso(`Diff do ${nomeP(diff.de)} enviado para o ${nomeP(para)}.`, "info");
            setDiff(null);
          }} />
      )}

      {vencedor && (
        <WinnerDialog c={c} p={vencedor} titulo={titulo} sessao={sessaoDe(vencedor)} resumo={resumos[vencedor.id] as Resumo}
          onDiff={() => abrirDiff(vencedor)} onAbrir={onAbrir} onAviso={onAviso}
          onClose={() => setVencedor(null)} />
      )}
    </div>
  );
}

function DiffModal({ d, outros, titulo, onClose, onEnviar }: {
  d: DiffAberto; outros: Participante[]; titulo: (p: Participante) => string;
  onClose: () => void; onEnviar: (para: Participante, pedido: string) => void;
}) {
  const arquivos = useMemo(() => separarDiff(d.texto).map(([path, t]) => parseUnified(t, `${d.cwd}/${path}`)), [d]);
  const [para, setPara] = useState(outros[0]?.id ?? "");
  const [pedido, setPedido] = useState("");
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal cmp-diff-modal">
        <div className="modal-head"><h2><FileDiff size={16} /> {d.titulo}</h2><button className="icon-btn" onClick={onClose}><X size={16} /></button></div>
        <div className="cmp-diff-body">
          {arquivos.length === 0 ? <div className="hint">Sem diferenças.</div> : arquivos.map((p, i) => <DiffView key={i} patch={p} cwd={d.cwd} />)}
        </div>
        {outros.length > 0 && (
          <div className="cmp-ref">
            <Send size={13} /> <span>Enviar como referência para</span>
            <Select down={false} value={para} options={outros.map((x) => ({ id: x.id, label: titulo(x) }))} onChange={setPara} />
            <input className="input" value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Pedido (opcional), ex.: use a validação dele, mas mantenha seus testes" />
            <button className="btn sm primary" disabled={!para} onClick={() => { const o = outros.find((x) => x.id === para); if (o) onEnviar(o, pedido); }}>Enviar</button>
          </div>
        )}
      </div>
    </div>
  );
}

function WinnerDialog({ c, p, titulo, sessao, resumo, onDiff, onAbrir, onAviso, onClose }: {
  c: Comparacao; p: Participante; titulo: (p: Participante) => string; sessao?: Session; resumo: Resumo;
  onDiff: () => void; onAbrir: (localId: string) => void; onAviso: (t: string, tom: "info" | "error") => void; onClose: () => void;
}) {
  const outros = c.participantes.filter((x) => x.id !== p.id && x.cwd);
  const [descartar, setDescartar] = useState(true);
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [conflito, setConflito] = useState(false);
  const [pr, setPr] = useState<{ repo: string; branchPadrao: string } | null>(null);

  const marcar = () => mudarComparacao(c.id, (x) => ({ ...x, vencedor: p.id }));
  const descartarOutros = async () => {
    if (!descartar) return [];
    const falhas: string[] = [];
    for (const o of outros) {
      const e = await descartarWorktree(o.cwd!);
      if (e) falhas.push(`${titulo(o)}: ${e}`);
    }
    mudarComparacao(c.id, (x) => ({ ...x, participantes: x.participantes.map((y) => (outros.some((o) => o.id === y.id) ? { ...y, cwd: undefined, descartado: true } : y)) }));
    return falhas;
  };

  const trazer = async () => {
    setOcupado("trazer"); setErro(""); setConflito(false);
    const r = await trazerAlteracoes(c, p.cwd!);
    if (!r.ok) { setOcupado(""); setErro(r.erro); setConflito(!!r.conflito); return; }
    marcar();
    const falhas = await descartarOutros();
    setOcupado("");
    onAviso(`Alterações do ${titulo(p)} trazidas para ${r.branch}, sem commit: revise e commite no repositório.${falhas.length ? ` Não consegui remover: ${falhas.join("; ")}` : ""}`, falhas.length ? "error" : "info");
    onClose();
  };
  const abrirPr = async () => {
    setOcupado("pr"); setErro("");
    const g = await ghEstado(p.cwd!);
    setOcupado("");
    if (g.tipo !== "ok") return setErro(g.tipo === "sem-gh" ? "O GitHub CLI (gh) não está instalado." : g.tipo === "sem-login" ? "Entre no GitHub (gh auth login) para abrir PR." : "Este repositório não está no GitHub.");
    setPr({ repo: g.repo.nomeComDono, branchPadrao: g.repo.branchPadrao });
  };

  if (pr) return (
    <OpenPrDialog cwd={p.cwd!} repo={pr.repo} branchPadrao={pr.branchPadrao} tituloSessao={c.tarefa} arquivos={resumo.arquivos.map((f) => f.path)} issue={c.issue}
      onClose={onClose} onDone={() => { marcar(); descartarOutros(); }} />
  );

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !ocupado && onClose()}>
      <div className="modal cmp-win-modal">
        <div className="modal-head"><h2><Trophy size={16} /> Ficar com o {titulo(p)}</h2><button className="icon-btn" onClick={onClose} disabled={!!ocupado}><X size={16} /></button></div>
        <p className="cmp-win-res">
          {resumo.arquivos.length} {resumo.arquivos.length === 1 ? "arquivo" : "arquivos"} <span className="add">+{resumo.add}</span> <span className="del">−{resumo.del}</span>
          <button className="btn sm" onClick={onDiff}><FileDiff size={12} /> Ver o diff</button>
        </p>
        <div className="cmp-win-ops">
          <button className="cmp-op" disabled={!!ocupado} onClick={trazer}>
            {ocupado === "trazer" ? <Loader2 size={16} className="spin" /> : <ArrowDownToLine size={16} />}
            <span><b>Trazer as alterações</b><small>Aplica no repositório de origem (na branch em que ele estiver, hoje <code>{c.origem}</code>), sem commit. O commit fica com você.</small></span>
          </button>
          <button className="cmp-op" disabled={!!ocupado} onClick={abrirPr}>
            {ocupado === "pr" ? <Loader2 size={16} className="spin" /> : <GitPullRequest size={16} />}
            <span><b>Abrir PR</b><small>Commita no worktree e abre o PR a partir da branch <code>{p.branch}</code>.</small></span>
          </button>
          <button className="cmp-op" disabled={!!ocupado || !sessao} onClick={() => { marcar(); if (sessao) onAbrir(sessao.localId); onClose(); }}>
            <MessageSquare size={16} />
            <span><b>Continuar a conversa</b><small>Marca como vencedor e abre a sessão dele para ajustar.</small></span>
          </button>
        </div>
        {outros.length > 0 && (
          <label className="cmp-descartar">
            <input type="checkbox" checked={descartar} onChange={(e) => setDescartar(e.target.checked)} />
            <Trash2 size={13} /> Remover os worktrees dos outros ({outros.map(titulo).join(", ")}) ao trazer ou abrir o PR. Branches sem merge ficam guardadas.
          </label>
        )}
        {erro && <div className="notice error"><AlertCircle size={13} /> {erro}{conflito && <> <button className="btn sm" onClick={abrirPr}>Abrir PR em vez disso</button></>}</div>}
      </div>
    </div>
  );
}
