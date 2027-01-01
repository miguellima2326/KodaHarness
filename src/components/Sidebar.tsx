import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { FilaPedidos } from "./FilaPedidos";
import type { PedidoPendente } from "../aprovar-logic";
import { ChevronDown, FolderOpen, Plus, RefreshCw, Search, GitBranch, Settings, Puzzle, Server, Bot, Pin, EyeOff, History, Columns3, ListChecks, PictureInPicture2, PanelLeft, Laptop, SquareTerminal, X, Pencil } from "lucide-react";
import type { EngineId, Session } from "../types";
import type { Uso } from "../usage-logic";
import { UsagePanel } from "./UsagePanel";
import { alternarBarra, fecharGaveta, MAC, mostrarBarra } from "../layout";
import { AvisoAtualizacao } from "./Atualizacao";
import { adapterOf, ENGINE_ORDER } from "../engines";
import { updateSettings, useSettings } from "../settings";
import { alternar, cortarLista, faixaDeTempo, grupoAberto, MAIS_POR_VEZ, POR_PROJETO, organizar, projetoDaSelecionada, separarPorLugar, type Grupo } from "../sidebar-logic";
import type { TermMaquina } from "./TerminalMaquina";
import { raizDoProjeto } from "../projeto-logic";
import { rotuloDaPasta } from "../remote";
import { ehRemota, juntar, separar } from "../remote-logic";
import { EngineBadge } from "./EngineBadge";
import { MenuSessao } from "./MenuSessao";
import type { Marca } from "../sessoes-logic";
import { guardarOrdem, lerOrdem, mover, ordenar } from "../ordem-logic";
import { estadoDe, tituloDaComparacao, type Comparacao } from "../comparar-logic";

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
  sessions: todas, selected, home, usos, view, modo, onMarca, onPainel, onRefresh, comparacoes, cmpSel, pedidos, onResponder, terminais, termSel, onFecharTerminal, ...sair
}: {
  /** Ao lado da conversa, fora da tela ou por cima dela (specs/022). */
  modo: "lado" | "fora" | "gaveta";
  sessions: Session[];
  selected?: string;
  home: string;
  usos: Partial<Record<EngineId, Uso>>;
  view: string;
  onSelect: (id: string) => void;
  onMarca: (id: string, m: Marca) => void;
  onPainel: () => void;
  /** Sem pasta: escolhe na tela; com pasta: já no projeto. */
  onNew: (pasta?: string) => void;
  onNovoProjeto: () => void;
  onRefresh: () => void;
  onView: (v: "settings" | "extensions" | "setup" | "uso" | "specs") => void;
  comparacoes: Comparacao[];
  cmpSel: string | null;
  onNewCmp: () => void;
  onCmp: (id: string) => void;
  pedidos: PedidoPendente[];
  onResponder: (p: PedidoPendente, escolha: "allow" | "always" | "deny") => void;
  /** Terminais abertos direto nas máquinas por SSH (specs/024). */
  terminais: TermMaquina[];
  termSel?: string;
  onNovoTerminal: (maquina: string) => void;
  onTerminal: (id: string) => void;
  onFecharTerminal: (id: string) => void;
}) {
  // O que leva a outra tela ou abre uma janela fecha a gaveta.
  const onSelect = (id: string) => { fecharGaveta(); sair.onSelect(id); };
  const onNew = (pasta?: string) => { fecharGaveta(); sair.onNew(pasta); };
  const onNovoProjeto = () => { fecharGaveta(); sair.onNovoProjeto(); };
  const onView: typeof sair.onView = (v) => { fecharGaveta(); sair.onView(v); };
  const onNewCmp = () => { fecharGaveta(); sair.onNewCmp(); };
  const onCmp = (id: string) => { fecharGaveta(); sair.onCmp(id); };
  const onNovoTerminal = (m: string) => { fecharGaveta(); sair.onNovoTerminal(m); };
  const onTerminal = (id: string) => { fecharGaveta(); sair.onTerminal(id); };
  // Ctrl+Shift+P abre a fila de pedidos, que mora aqui: a barra precisa estar à vista.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p" && pedidos.length) mostrarBarra();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [pedidos.length]);
  const settings = useSettings();
  // Sessões de comparações ficam dentro da comparação, não na lista de projetos (specs/007).
  const pastasCmp = useMemo(() => new Set(comparacoes.flatMap((c) => c.participantes.map((p) => p.cwd).filter(Boolean))), [comparacoes]);
  const sessions = useMemo(() => todas.filter((s) => !pastasCmp.has(s.cwd)), [todas, pastasCmp]);
  const resumoCmp = (c: Comparacao) => {
    const est = c.participantes.map((p) => estadoDe(p, p.cwd ? todas.filter((s) => s.cwd === p.cwd).sort((a, b) => b.updatedMs - a.updatedMs)[0] : undefined));
    if (est.includes("esperando")) return { txt: "esperando", cls: "wait" };
    const ativos = est.filter((e) => e !== "espera" && e !== "removido");
    const prontos = ativos.filter((e) => e === "terminou" || e === "erro").length;
    if (c.vencedor) return { txt: "decidida", cls: "" };
    return { txt: `${prontos}/${ativos.length}`, cls: prontos === ativos.length ? "" : "run" };
  };
  const [q, setQ] = useState("");
  const [editando, setEditando] = useState<string>();
  const [filter, setFilter] = useState<EngineId | "all">("all");
  // Projetos abertos (o padrão é fechado; lembrado entre aberturas — specs/005).
  const [abertos, setAbertos] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("koda.grupos.abertos") ?? "[]")); } catch { return new Set(); }
  });
  // Quantas sessões cada projeto mostra (specs/029); volta ao começo ao reabrir o Koda.
  const [limites, setLimites] = useState<Record<string, number>>({});
  const [mostrarAntigas, setMostrarAntigas] = useState(false);
  // Sessão selecionada quando o usuário recolheu o projeto dela.
  const [recolhidoEm, setRecolhidoEm] = useState<string>();
  const alternarGrupo = (cwd: string, aberto: boolean) => setAbertos((a) => {
    const n = new Set(a);
    if (aberto) n.delete(cwd); else n.add(cwd);
    localStorage.setItem("koda.grupos.abertos", JSON.stringify([...n]));
    return n;
  });
  const sb = settings.sidebar ?? {};
  const dias = sb.dias ?? 7;
  const fixados = sb.fixados ?? [];
  const escondidos = sb.escondidos ?? [];
  const projetos = sb.projetos ?? [];
  const mudarLista = (k: "fixados" | "escondidos" | "projetos", cwd: string) =>
    updateSettings((x) => ({ ...x, sidebar: { ...(x.sidebar ?? {}), [k]: alternar(x.sidebar?.[k] ?? [], cwd) } }));
  const cwdSelecionada = projetoDaSelecionada(sessions.find((s) => s.localId === selected), recolhidoEm);
  const engines = ENGINE_ORDER.filter((e) => settings.engines[e].enabled || sessions.some((s) => s.engine === e));

  const lista = useMemo(
    () => organizar(sessions, { busca: q, agente: filter, agora: Date.now(), dias, mostrarAntigas, fixados, escondidos, projetos }),
    [sessions, q, filter, dias, mostrarAntigas, fixados, escondidos, projetos],
  );
  const active = lista.ativas;
  const buscando = q.trim().length > 0;
  // Este computador e cada máquina por SSH (specs/024). Sem máquina, a barra fica como sempre foi.
  const lugares = separarPorLugar(lista, settings.machines.map((m) => m.id), buscando, terminais.map((t) => t.maquina));
  const separado = settings.machines.length > 0 || lugares.some((l) => l.maquina);
  const [fechados, setFechados] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("koda.lugares.fechados") ?? "[]"); } catch { return []; }
  });
  const alternarLugar = (id: string) => {
    const n = alternar(fechados, id);
    localStorage.setItem("koda.lugares.fechados", JSON.stringify(n));
    setFechados(n);
  };

  // O painel de uso segue o agente da sessão aberta (ou o padrão).
  const engineUso: EngineId = sessions.find((s) => s.localId === selected)?.engine ?? settings.defaultEngine;

  // Ordem das ativas escolhida à mão (specs/025). Eventos de ponteiro: o arrastar do HTML é do Tauri (soltar arquivos).
  const [ordem, setOrdem] = useState(() => lerOrdem(localStorage.getItem("koda.ativas.ordem")));
  const [arraste, setArraste] = useState<{ id: string; ids: string[] }>();
  const acabouDeArrastar = useRef(false);
  const pararArraste = useRef<() => void>(undefined);
  useEffect(() => () => pararArraste.current?.(), []);
  const podeOrdenar = !buscando && filter === "all";
  const emOrdem = (l: Session[]) => {
    const certas = ordenar(l, ordem);
    if (!arraste || !certas.some((s) => s.localId === arraste.id)) return certas;
    return [...certas].sort((a, b) => arraste.ids.indexOf(a.localId) - arraste.ids.indexOf(b.localId));
  };
  const gravarOrdem = (ids: string[], secao: Session[]) => {
    const n = guardarOrdem(ordem, ids.flatMap((id) => secao.find((s) => s.localId === id) ?? []));
    localStorage.setItem("koda.ativas.ordem", JSON.stringify(n));
    setOrdem(n);
  };
  const pegar = (e: React.PointerEvent, id: string, secao: Session[]) => {
    if (e.button !== 0 || !podeOrdenar || secao.length < 2) return;
    const caixa = e.currentTarget.closest(".group")!;
    const y0 = e.clientY;
    const originais = secao.map((s) => s.localId);
    let ids: string[] | undefined;
    const mexer = (ev: PointerEvent) => {
      if (!ids && Math.abs(ev.clientY - y0) < 6) return;
      const outras = [...caixa.querySelectorAll<HTMLElement>("[data-ativa]")].filter((x) => x.dataset.ativa !== id);
      const para = outras.filter((x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 < ev.clientY; }).length;
      ids = mover(originais, id, para);
      setArraste({ id, ids });
    };
    const fim = () => {
      window.removeEventListener("pointermove", mexer);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", fim);
      window.removeEventListener("keydown", tecla, true);
      pararArraste.current = undefined;
      setArraste(undefined);
      // O clique que vem depois de soltar não abre a sessão.
      if (ids) { acabouDeArrastar.current = true; setTimeout(() => { acabouDeArrastar.current = false; }); }
    };
    const soltar = () => { if (ids) gravarOrdem(ids, secao); fim(); };
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape" && ids) { ev.preventDefault(); ev.stopPropagation(); fim(); } };
    window.addEventListener("pointermove", mexer);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", fim);
    window.addEventListener("keydown", tecla, true);
    pararArraste.current = fim;
  };

  /** `secao`: as ativas da mesma seção, quando a linha pode mudar de lugar. */
  const row = (s: Session, secao?: Session[]) => (
    <div key={s.localId} className={`row-item ${arraste?.id === s.localId ? "arrastando" : ""}`} data-ativa={secao ? s.localId : undefined}>
      <button
        className={`row ${s.localId === selected && view === "chat" ? "sel" : ""} ${s.unread ? "unread" : ""} ${s.cor ? "com-cor" : ""}`}
        onClick={() => { if (!acabouDeArrastar.current) onSelect(s.localId); }}
        onContextMenu={(e) => { e.preventDefault(); setEditando(s.localId); }}
        onPointerDown={secao && ((e) => pegar(e, s.localId, secao))}
        onKeyDown={secao && ((e) => {
          if (!e.altKey || !podeOrdenar || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
          e.preventDefault();
          const ids = secao.map((x) => x.localId);
          gravarOrdem(mover(ids, s.localId, ids.indexOf(s.localId) + (e.key === "ArrowUp" ? -1 : 1)), secao);
        })}
        style={s.cor ? ({ "--cor": s.cor } as React.CSSProperties) : undefined}
        title={`${adapterOf(s.engine).label} · ${rotuloDaPasta(s.cwd) ? rotuloDaPasta(s.cwd) + ": " + separar(s.cwd).path : s.cwd}${secao && secao.length > 1 && podeOrdenar ? "\nArraste para mudar a ordem (ou Alt+↑ e Alt+↓)" : ""}`}
      >
        <StatusDot s={s} />
        <EngineBadge engine={s.engine} size={18} />
        <span className="row-title">{s.title}</span>
        {raizDoProjeto(s.cwd) !== s.cwd && <span className="row-wt" title={`Worktree${s.branch ? " na branch " + s.branch : ""}`}><GitBranch size={11} /></span>}
        {s.status === "waiting"
          ? <span className="row-wait" title="Esperando você (permissão ou pergunta)">esperando</span>
          : <span className="row-time">{timeAgo(s.updatedMs)}</span>}
      </button>
      <button className="icon-btn row-editar" title="Nome e cor" aria-label={`Nome e cor de ${s.title}`} aria-expanded={editando === s.localId}
        onClick={() => setEditando(editando === s.localId ? undefined : s.localId)}><Pencil size={12} /></button>
      {editando === s.localId && <MenuSessao naBarra s={s} onSalvar={(m) => onMarca(s.localId, m)} onFechar={() => setEditando(undefined)} />}
    </div>
  );
  const linhasAtivas = (l: Session[]) => { const secao = emOrdem(l); return secao.map((s) => row(s, secao)); };

  const grupo = ({ cwd, sessoes: list, fixado }: Grupo<Session>) => {
    const aberto = grupoAberto(cwd, abertos, buscando, cwdSelecionada);
    const limite = limites[cwd] ?? POR_PROJETO;
    const { linhas, resto } = cortarLista(list, buscando ? Infinity : limite, selected);
    const faixas = list.length > POR_PROJETO && !buscando;
    const branch = list.find((s) => s.cwd === cwd && s.branch)?.branch;
    return (
      <div className={`group projeto ${aberto ? "aberto" : ""}`} key={cwd}>
        <div className="group-head-wrap">
          <button className="group-head" onClick={() => { alternarGrupo(cwd, aberto); setRecolhidoEm(aberto ? selected : undefined); }} title={cwd}>
            <ChevronDown size={13} className={`chev ${aberto ? "open" : ""}`} />
            {fixado ? <Pin size={12} className="pin-on" /> : <FolderOpen size={13} />}
            <span className="group-name">{projectName(cwd, home)}</span>
            {!separado && rotuloDaPasta(cwd) && <span className="mach-tag" title={separar(cwd).path}><Server size={10} /> {rotuloDaPasta(cwd)}</span>}
            {branch && <span className="branch" title={branch}><GitBranch size={11} /><span>{branch}</span></span>}
            <span className="count">{list.length}</span>
          </button>
          <span className="group-acts">
            <button className="icon-btn" title="Novo agente neste projeto" onClick={() => onNew(cwd)}><Plus size={13} /></button>
            <button className="icon-btn" title={fixado ? "Desafixar" : "Fixar no topo"} onClick={() => mudarLista("fixados", cwd)}><Pin size={12} /></button>
            <button className="icon-btn" title={list.length ? "Esconder este projeto (volta em Configurações)" : "Tirar da lista (a pasta continua no disco)"} onClick={() => mudarLista(!list.length && projetos.includes(cwd) ? "projetos" : "escondidos", cwd)}><EyeOff size={12} /></button>
          </span>
        </div>
        {aberto && linhas.length > 0 && (
          <div className="projeto-sessoes">
            {linhas.map((s, i) => {
              const f = faixaDeTempo(s.updatedMs, Date.now());
              return (
                <Fragment key={s.localId}>
                  {faixas && (i === 0 || faixaDeTempo(linhas[i - 1].updatedMs, Date.now()) !== f) && <div className="faixa">{f}</div>}
                  {row(s)}
                </Fragment>
              );
            })}
            {!buscando && (resto > 0 || limite > POR_PROJETO) && (
              <div className="ver-mais">
                {resto > 0 && <button className="btn-link" onClick={() => setLimites((x) => ({ ...x, [cwd]: limite + MAIS_POR_VEZ }))}>Ver mais {Math.min(resto, MAIS_POR_VEZ)}{resto > MAIS_POR_VEZ ? ` de ${resto}` : ""}</button>}
                {limite > POR_PROJETO && <button className="btn-link" onClick={() => setLimites((x) => ({ ...x, [cwd]: POR_PROJETO }))}>Ver menos</button>}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const secao = ({ maquina: id, ativas, grupos }: (typeof lugares)[number]) => {
    const m = id ? settings.machines.find((x) => x.id === id) : undefined;
    const nome = id ? m?.name ?? "máquina removida" : "Neste computador";
    const aberto = buscando || !fechados.includes(id ?? "");
    const guardadas = grupos.reduce((n, g) => n + g.sessoes.length, 0);
    return (
      <section className="lugar" key={id ?? ""} aria-label={nome}>
        <div className="lugar-head">
          <button className="lugar-nome" aria-expanded={aberto} title={m ? `${m.name} · SSH · ${m.target}` : nome} onClick={() => alternarLugar(id ?? "")}>
            <ChevronDown size={13} className={`chev ${aberto ? "open" : ""}`} />
            {id ? <Server size={13} /> : <Laptop size={13} />}
            <span>{nome}</span>
            {id && <small>SSH</small>}
            {!aberto && guardadas > 0 && <span className="count">{guardadas}</span>}
          </button>
          {m && <button className="icon-btn sm" title={`Abrir um terminal em ${m.name}`} aria-label={`Abrir um terminal em ${m.name}`} onClick={() => onNovoTerminal(m.id)}><SquareTerminal size={14} /></button>}
          {m && <button className="icon-btn sm" title={`Nova sessão em ${m.name}`} aria-label={`Nova sessão em ${m.name}`} onClick={() => onNew(juntar(m.id, m.lastDir || m.home || "/"))}><Plus size={14} /></button>}
          {!id && !buscando && <button className="btn-link" title="Criar uma pasta nova, já com git" onClick={onNovoProjeto}><Plus size={12} /> Novo</button>}
        </div>
        {id && terminais.filter((t) => t.maquina === id).map((t) => (
          <div key={t.id} className="row-wrap">
            <button className={`row ${termSel === t.id ? "sel" : ""}`} onClick={() => onTerminal(t.id)}>
              <SquareTerminal size={14} className="cmp-row-ico" />
              <span className="row-title">Terminal {t.n}</span>
            </button>
            <button className="term-x" title="Fechar o terminal (encerra o que estiver rodando nele)" aria-label={`Fechar o terminal ${t.n}`} onClick={() => onFecharTerminal(t.id)}><X size={11} /></button>
          </div>
        ))}
        {ativas.length > 0 && (
          <div className="group">
            <div className="group-head static">Ativas</div>
            {linhasAtivas(ativas)}
          </div>
        )}
        {aberto && grupos.map(grupo)}
      </section>
    );
  };

  return (
    <aside className={`sidebar ${modo}`} tabIndex={-1}>
      <div className="side-top" data-tauri-drag-region>
        <span className="brand"><img src="/koda.svg" width={20} height={20} alt="" /> Koda</span>
        <button className="icon-btn" title={`Recolher a barra lateral (${MAC ? "Cmd" : "Ctrl"}+B)`} onClick={alternarBarra}><PanelLeft size={15} /></button>
        <button className="icon-btn" title="Recarregar histórico" onClick={onRefresh}><RefreshCw size={15} /></button>
        <button className={`icon-btn ${view === "specs" ? "on" : ""}`} title="Specs: features do projeto pelo método SDD" onClick={() => onView("specs")}><ListChecks size={15} /></button>
        <button className="icon-btn" title="Nova comparação: a mesma tarefa para vários agentes (Ctrl+Shift+N)" onClick={onNewCmp}><Columns3 size={15} /></button>
        <button className="icon-btn" title="Ícone flutuante do Koda: mostra o que está rodando, por cima dos outros programas (Ctrl+Shift+O)" onClick={onPainel}><PictureInPicture2 size={15} /></button>
        <button className="icon-btn accent" title="Nova sessão (Ctrl+N)" onClick={() => onNew()}><Plus size={16} /></button>
      </div>
      <FilaPedidos pedidos={pedidos} onResponder={onResponder} onAbrir={onSelect} />
      <div className="search">
        <Search size={14} />
        <input placeholder="Buscar sessões…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters">
        <button className={`chip ${filter === "all" ? "sel" : ""}`} onClick={() => setFilter("all")}>Todos</button>
        {engines.map((e) => (
          <button key={e} className={`chip ${filter === e ? "sel" : ""}`} onClick={() => setFilter(filter === e ? "all" : e)} title={adapterOf(e).label}>
            <EngineBadge engine={e} size={15} /> {adapterOf(e).label.split(" ")[0]}
          </button>
        ))}
      </div>

      <div className="side-scroll">
        {comparacoes.length > 0 && (
          <div className="group">
            <div className="group-head static">Comparações</div>
            {comparacoes.map((c) => {
              const r = resumoCmp(c);
              return (
                <button key={c.id} className={`row ${cmpSel === c.id ? "sel" : ""}`} onClick={() => onCmp(c.id)} title={c.tarefa}>
                  <Columns3 size={14} className="cmp-row-ico" />
                  <span className="row-title">{tituloDaComparacao(c)}</span>
                  <span className={r.cls === "wait" ? "row-wait" : `row-time ${r.cls}`}>{r.txt}</span>
                </button>
              );
            })}
          </div>
        )}
        {separado ? lugares.map(secao) : (
          <>
            {active.length > 0 && (
              <div className="group">
                <div className="group-head static">Ativas</div>
                {linhasAtivas(active)}
              </div>
            )}
            {!buscando && (
              <div className="proj-head">
                <span>Projetos</span>
                <button className="btn-link" title="Criar uma pasta nova, já com git" onClick={onNovoProjeto}><Plus size={12} /> Novo</button>
              </div>
            )}
            {lista.grupos.map(grupo)}
          </>
        )}
        {lista.grupos.length === 0 && active.length === 0 && (buscando || lista.antigas > 0 || comparacoes.length === 0) && (
          <div className="side-empty">{buscando ? "Nenhuma sessão encontrada." : lista.antigas ? `Nada nos últimos ${dias} dias.` : "Nenhuma sessão."}</div>
        )}
        {!buscando && (lista.antigas > 0 || mostrarAntigas) && (
          <button className="side-more" onClick={() => setMostrarAntigas(!mostrarAntigas)}>
            <History size={12} /> {mostrarAntigas ? "Só as recentes" : `Ver mais antigas (${lista.antigas})`}
          </button>
        )}
        {!buscando && lista.escondidos > 0 && (
          <button className="side-more faint" onClick={() => onView("settings")} title="Configurações → Geral → Projetos escondidos">
            <EyeOff size={12} /> {lista.escondidos === 1 ? "1 projeto escondido" : `${lista.escondidos} projetos escondidos`}
          </button>
        )}
      </div>

      <AvisoAtualizacao />
      <div className="side-foot">
        <UsagePanel engine={engineUso} uso={usos[engineUso]} onGastos={() => onView("uso")} />
        <div className="foot-btns">
          <button className={`foot-btn icon ${view === "setup" ? "sel" : ""}`} onClick={() => onView("setup")} title="Agentes prontos? (instalar e entrar)"><Bot size={15} /></button>
          <button className={`foot-btn ${view === "extensions" ? "sel" : ""}`} onClick={() => onView("extensions")}><Puzzle size={15} /> Extensões</button>
          <button className={`foot-btn ${view === "settings" ? "sel" : ""}`} onClick={() => onView("settings")}><Settings size={15} /> Configurações</button>
        </div>
      </div>
    </aside>
  );
}
