import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { Globe, Power, FolderOpen, GitBranch, Plus, SquareTerminal, GitCompareArrows, X, Server, Play, Square, Wrench, ExternalLink, Loader2, Check, AlertCircle, Columns3, Clock, Pencil, Zap } from "lucide-react";
import { TerminalPane, closeTerminal, rodarNoTerminal } from "./components/Terminal";
import { TerminalMaquina, type TermMaquina } from "./components/TerminalMaquina";
import { proximoNumero } from "./sidebar-logic";
import { SpecsView } from "./components/SpecsView";
import { lerSkill } from "./sdd";
import { COMANDO_INSTALAR, mensagemDoPasso, type Passo } from "./sdd-logic";
import { PrepDialog } from "./components/PrepDialog";
import { GastoChip } from "./components/GastoChip";
import { issuesGuardadas, tituloDaSessao } from "./issue-logic";
import { avisarNaIssue } from "./github";
import { UsoView } from "./components/UsoView";
import { NewCompare, type NovaComparacao } from "./components/NewCompare";
import { CompareView } from "./components/CompareView";
import { guardarComparacoes, listarComparacoes, mudarComparacao } from "./comparar";
import { estadoDe, nomeDoWorktree, todosPararam, ROTULO_ESTADO, type Comparacao, type Participante } from "./comparar-logic";
import { createWorktree } from "./git";
import { gastoGuardado, guardarGasto } from "./gasto";
import { codexInfo } from "./gasto-logic";
import { carregarPreparacao, copiarArquivos, rodarEsperando, rodarServidor } from "./worktree";
import { worktreeInfo } from "./git";
import type { Preparacao } from "./worktree-logic";
import { ChangesPanel } from "./components/Changes";
import { PainelNavegador } from "./components/Navegador";
import { flush } from "./engines/base";
import { agenteParou, agenteUsando, decidirSite, prepararAgente, acessoDe, useNavegador } from "./navegador";
import { idDoPedido, pedidoDoNavegador, USAR_SITE, VARIAVEL } from "./navegador-logic";
import { Sidebar, projectName } from "./components/Sidebar";
import { MessageItem, Markdown, GrupoDeAcoes } from "./components/Message";
import { agrupar } from "./acoes-logic";
import { comoAplicar } from "./opcao-logic";
import { lerComandoEffort, mensagemEffort } from "./effort-logic";
import { NewProject } from "./components/NewProject";
import { Composer } from "./components/Composer";
import { AvisoRetorno } from "./components/AvisoRetorno";
import { devePedirRecap } from "./retorno-logic";
import { adiantar, devolver, editavel, proximaParaEntregar, temEntregue, tirar } from "./fila-logic";
import { CelularAvisos } from "./components/Celular";
import { usePonteCelular } from "./celular";
import { NewSession, type NewSessionOpts } from "./components/NewSession";
import { SettingsView } from "./components/Settings";
import { ExtensionsView } from "./components/Extensions";
import { EngineBadge } from "./components/EngineBadge";
import { KodaFace, KODA_LABEL, type KodaEstado } from "./components/KodaFace";
import { adapterOf } from "./engines";
import { claudeHistoryToItems } from "./engines/claude";
import type { Ctx, Effects } from "./engines/base";
import { cacheCommands, getSettings, parseEnv, useSettings, updateSettings } from "./settings";
import type { AnexoEnviado, EngineId, Item, NaFila, Session, SessionMeta } from "./types";
import { usoCodex, type Uso } from "./usage-logic";
import { maquina, pastaParaExibir, remoteDe, rotuloDaPasta } from "./remote";
import { juntar, programaRemoto, separar, tipoDoErro } from "./remote-logic";
import { AgentsSetup } from "./components/AgentsSetup";
import { verificarAgentes } from "./agents";
import { carregarModelos } from "./modelos";
import { classificar, deveAvisar, montarAviso, pendencias, prefsDe, type EventoBruto } from "./notify-logic";
import { avisar, mostrarNumero, ouvirAcoes, ouvirCliques } from "./notify";
import { botoesDoAviso, chaveDoPedido, lerChave, pendentes, riscoDoPedido } from "./aprovar-logic";
import { montarEnvio, type Rascunho } from "./envio-logic";
import { miniatura } from "./anexar";
import { lerMarcas, marcaDe, marcar, type Marca, type Marcas } from "./sessoes-logic";
import { MenuSessao } from "./components/MenuSessao";
import { linhasDoPainel } from "./painel-logic";
import { alternarBolha } from "./rodando";
import { abrirFora } from "./abrir";
import { BotaoBarra } from "./components/BotaoBarra";
import { MenuMais, type Acao } from "./components/MenuMais";
import { fecharGaveta, useArranjo, useEscPorCima, useFocoDaGaveta, useTeclasDaBarra } from "./layout";
import { painelAoMudar } from "./layout-logic";
import { focarCaixa } from "./foco";
import { ancorar, manterRolagem, medida, type Ancora } from "./rolagem";
import { iniciarAtualizacao, sessoesMudaram } from "./atualizacao";
import "./App.css";

type View = "chat" | "settings" | "extensions" | "setup" | "compare" | "uso" | "specs" | "terminal";

/** Estado do rosto do Koda para uma sessão. */
function kodaEstado(s: Session): KodaEstado {
  if (s.status === "running") return s.streaming ? "escrevendo" : "pensando";
  if (s.status === "waiting") return "parado";
  const last = s.items[s.items.length - 1];
  if (last?.kind === "notice" && last.tone === "error") return "erro";
  return s.live ? "pronto" : "parado";
}

function fromMeta(m: SessionMeta): Session {
  const cfg = getSettings().engines.claude;
  const issue = issuesGuardadas(localStorage.getItem("koda.issues"))[m.id];
  return {
    localId: m.id, engine: "claude", remoteId: m.id, path: m.path, cwd: m.cwd, branch: m.branch, issue,
    title: issue ? tituloDaSessao(issue.numero, issue.titulo) : m.title,
    gasto: gastoGuardado({ localId: m.id, remoteId: m.id }),
    updatedMs: m.updatedMs, items: [], streaming: "", thinkBuf: "", status: "idle", live: false, loaded: false,
    model: cfg.defaultModel, permissionMode: cfg.defaultMode, unread: false,
  };
}

/** O que gravamos em disco para motores sem histórico legível. */
function toStored(s: Session) {
  const { streaming, thinkBuf, live, status, unread, dynModels, dynModes, turnStartMs, prep, fila, cor, nova, ritmo, ...rest } = s;
  void streaming; void thinkBuf; void live; void status; void unread; void dynModels; void dynModes; void turnStartMs; void prep; void fila; void cor; void nova; void ritmo;
  return rest;
}

export default function App() {
  const settings = useSettings();
  const [sessions, setSessions] = useState<Session[]>([]);
  const store = useRef(new Map<string, Session>());
  const stderr = useRef(new Map<string, string[]>());
  const [selected, setSelected] = useState<string>();
  const selectedRef = useRef<string | undefined>(undefined);
  selectedRef.current = selected;
  const [view, setView] = useState<View>("chat");
  const viewRef = useRef<View>("chat");
  viewRef.current = view;
  const [showNew, setShowNew] = useState(false);
  const [pastaNova, setPastaNova] = useState<string>();
  const [showProjeto, setShowProjeto] = useState(false);
  const novaSessao = useCallback((pasta?: string) => { setPastaNova(pasta); setShowNew(true); }, []);
  // Comparações (specs/007).
  const [comparacoes, setComparacoes] = useState<Comparacao[]>(listarComparacoes);
  const [cmpSel, setCmpSel] = useState<string | null>(null);
  const [cmpAviso, setCmpAviso] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  useEffect(() => {
    if (!cmpAviso) return;
    const t = setTimeout(() => setCmpAviso(null), cmpAviso.tone === "error" ? 15000 : 8000);
    return () => clearTimeout(t);
  }, [cmpAviso]);
  const [showNewCmp, setShowNewCmp] = useState(false);
  const cmpsRef = useRef(comparacoes);
  cmpsRef.current = comparacoes;
  useEffect(() => {
    const f = () => setComparacoes(listarComparacoes());
    window.addEventListener("koda-comparacoes", f);
    return () => window.removeEventListener("koda-comparacoes", f);
  }, []);
  const [home, setHome] = useState("");
  const homeRef = useRef("");
  // Limites por agente, guardados para aparecer já ao abrir o Koda (specs/005, História 4).
  const [usos, setUsos] = useState<Partial<Record<EngineId, Uso>>>(() => {
    try { return JSON.parse(localStorage.getItem("koda.uso") ?? "{}"); } catch { return {}; }
  });
  const guardarUso = useCallback((engine: EngineId, u: Uso) => setUsos((x) => {
    const n = { ...x, [engine]: u };
    localStorage.setItem("koda.uso", JSON.stringify(n));
    return n;
  }), []);
  const lerUsoCodex = useCallback(() => {
    invoke<{ rate_limits: unknown; timestamp?: string } | null>("codex_rate_limits")
      .then((r) => { const u = r && usoCodex(r.rate_limits, Date.parse(r.timestamp ?? "") || Date.now()); if (u) guardarUso("codex", u); })
      .catch(() => {});
  }, [guardarUso]);
  useEffect(() => { lerUsoCodex(); }, [lerUsoCodex]);


  // Nome e cor escolhidos (specs/013): entram só na cópia que vai para a tela.
  const marcas = useRef<Marcas>(lerMarcas(localStorage.getItem("koda.sessoes")));
  const commit = useCallback(() => {
    setSessions([...store.current.values()].sort((a, b) => b.updatedMs - a.updatedMs).map((s) => {
      const m = marcaDe(marcas.current, s);
      return m ? { ...s, title: m.nome ?? s.title, cor: m.cor } : s;
    }));
  }, []);
  const gravarMarca = useCallback((id: string, marca: Marca) => {
    const s = store.current.get(id);
    if (!s) return;
    // Nome igual ao automático não vira nome fixo (o título segue atualizando).
    marcas.current = marcar(marcas.current, s, { ...marca, nome: marca.nome === s.title ? undefined : marca.nome });
    localStorage.setItem("koda.sessoes", JSON.stringify(marcas.current));
    commit();
  }, [commit]);

  const patch = useCallback((id: string, fn: (s: Session) => Session) => {
    const s = store.current.get(id);
    if (!s) return;
    const n = fn(s);
    store.current.set(id, n);
    // Id novo do agente (primeira mensagem ou /clear): o nome e a cor vão junto.
    const marca = n.remoteId !== s.remoteId ? marcaDe(marcas.current, s) : undefined;
    if (marca) {
      marcas.current = marcar(marcas.current, n, marca);
      localStorage.setItem("koda.sessoes", JSON.stringify(marcas.current));
    }
    // Lembra a issue pelo id do agente, para sessões que voltam do histórico dele (specs/009).
    if (n.issue && n.remoteId && !s.remoteId) {
      const m = issuesGuardadas(localStorage.getItem("koda.issues"));
      m[n.remoteId] = n.issue;
      localStorage.setItem("koda.issues", JSON.stringify(m));
    }
    commit();
  }, [commit]);

  const save = useCallback((id: string) => {
    const s = store.current.get(id);
    if (!s || !adapterOf(s.engine).persist || !s.items.length) return;
    invoke("save_app_session", { id, data: toStored(s) }).catch(() => {});
  }, []);

  /** Tokens da sessão do Codex, lidos do histórico dela (specs/008). Só local. */
  const lerGastoCodex = useCallback((id: string) => {
    const s = store.current.get(id);
    if (!s?.remoteId || remoteDe(s.cwd).remote) return;
    invoke<{ info?: unknown } | null>("codex_rate_limits", { session: s.remoteId })
      .then((r) => {
        const atual = store.current.get(id);
        const g = r?.info && atual ? codexInfo(atual.gasto, r.info) : undefined;
        if (!atual || !g) return;
        patch(id, (x) => ({ ...x, gasto: g }));
        guardarGasto({ ...atual, gasto: g }, atual.gasto, separar(atual.cwd).path);
      })
      .catch(() => {});
  }, [patch]);

  const ctxFor = useCallback((id: string): Ctx => ({
    write: (msg) => invoke("write_stdin", { localId: id, msg }),
    patch: (fn) => patch(id, fn),
  }), [patch]);

  // Aviso do sistema: monta o texto, aplica as preferências e manda para a fila (specs/004).
  const notify = useCallback((id: string, ev: EventoBruto) => {
    const s = store.current.get(id);
    if (!s) return;
    const e = classificar(ev);
    // Sessão de uma comparação: "terminou" só avisa quando todos pararem (specs/007, FR-005).
    const cmp = cmpsRef.current.find((c) => c.participantes.some((p) => p.cwd === s.cwd));
    if (cmp && (e.kind === "done" || e.kind === "error")) {
      setTimeout(() => {
        const c = listarComparacoes().find((x) => x.id === cmp.id);
        if (!c) return;
        const sessaoDe = (p: Participante) => [...store.current.values()].filter((x) => x.cwd === p.cwd && p.cwd).sort((a, b) => b.updatedMs - a.updatedMs)[0];
        const est = c.participantes.map((p) => estadoDe(p, sessaoDe(p)));
        if (!todosPararam(est)) return;
        const cfg2 = getSettings();
        const prefs2 = prefsDe(cfg2.notifications, cfg2.notify);
        const olhandoCmp = !document.hidden && document.hasFocus() && viewRef.current === "compare";
        if (!prefs2.ligado || !prefs2.done || olhandoCmp) return;
        const corpo = c.participantes.map((p, i) => `${adapterOf(p.engine).label}: ${ROTULO_ESTADO[est[i]].toLowerCase()}`).join(" · ");
        avisar({ tipo: "done", localId: `cmp:${c.id}`, titulo: `Comparação · ${c.tarefa.slice(0, 50)} — todos terminaram`, corpo }, () => prefs2.sound);
      }, 400);
      return;
    }
    const cfg = getSettings();
    const prefs = prefsDe(cfg.notifications, cfg.notify);
    const olhando = !document.hidden && document.hasFocus() && selectedRef.current === id && viewRef.current === "chat";
    const duracao = s.turnStartMs ? Date.now() - s.turnStartMs : null;
    if (!deveAvisar(e.kind, prefs, duracao, olhando)) return;
    const maq = rotuloDaPasta(s.cwd) || undefined;
    const proj = projectName(s.cwd, homeRef.current) + (maq ? ` (${maq})` : "");
    const aviso = montarAviso(id, adapterOf(s.engine).label, proj, e, maq);
    // Pedido de permissão: botões no aviso; arriscado não tem Permitir (specs/010).
    if (e.kind === "permission" && e.requestId) {
      let pasta = s.cwd;
      try { pasta = remoteDe(s.cwd).path; } catch { /* pasta inválida: usa como está */ }
      const risco = riscoDoPedido(e.tool, e.input, pasta);
      if (risco) aviso.corpo = `${aviso.corpo}\nPedido arriscado (${risco}): abra o Koda para permitir.`;
      aviso.pedido = { chave: chaveDoPedido(id, e.requestId), botoes: botoesDoAviso(risco) };
    }
    avisar(aviso, () => prefsDe(getSettings().notifications, getSettings().notify).sound);
  }, []);

  const refresh = useCallback(async () => {
    const metas = await invoke<SessionMeta[]>("list_sessions");
    const byRemote = new Map([...store.current.values()].filter((s) => s.remoteId).map((s) => [s.remoteId!, s]));
    for (const m of metas) {
      const twin = byRemote.get(m.id);
      if (twin && twin.localId !== m.id) {
        // Sessão criada pelo app: só aprende onde está o histórico.
        store.current.set(twin.localId, { ...twin, path: m.path, branch: m.branch });
        continue;
      }
      const cur = store.current.get(m.id);
      if (!cur) store.current.set(m.id, fromMeta(m));
      else if (!cur.live) store.current.set(m.id, { ...cur, title: m.title, updatedMs: Math.max(cur.updatedMs, m.updatedMs), path: m.path });
    }
    commit();
  }, [commit]);

  const loadStored = useCallback(async () => {
    const list = await invoke<any[]>("list_app_sessions").catch(() => []);
    for (const d of list) {
      if (!d?.localId || typeof d.cwd !== "string" || !Array.isArray(d.items) || store.current.has(d.localId)) continue;
      store.current.set(d.localId, { streaming: "", thinkBuf: "", status: "idle", live: false, unread: false, engine: "claude", ...d, loaded: true, gasto: d.gasto ?? gastoGuardado(d) });
    }
    commit();
  }, [commit]);

  const proximaRef = useRef<(id: string) => void>(() => {});
  const entregarFilaRef = useRef<(id: string) => void>(() => {});

  /** Fim do turno: o navegador volta a ser da pessoa, e pedido de site em aberto não vale mais. */
  const soltarNavegador = useCallback((id: string) => {
    agenteParou(id);
    const aberto = (i: Item) => i.kind === "permission" && !i.resolved && !!pedidoDoNavegador(i.requestId);
    if (store.current.get(id)?.items.some(aberto)) patch(id, (x) => ({ ...x, items: x.items.map((i) => (aberto(i) ? { ...i, resolved: "deny" } as Item : i)) }));
  }, [patch]);

  // Eventos dos processos.
  useEffect(() => {
    invoke<string>("home_dir").then((h) => {
      setHome(h); homeRef.current = h;
      // Modelos do Antigravity: o seletor só tinha "Padrão".
      carregarModelos(h).then((ok) => { if (ok) commit(); }).catch(() => {});
      // Primeira vez sem nenhum agente pronto: abre "Agentes prontos?" (specs/003, FR-002).
      if (!localStorage.getItem("koda.setupVisto"))
        verificarAgentes("local", h)
          .then((r) => { if (!Object.values(r).some((v) => v.estado === "pronto")) setView("setup"); else localStorage.setItem("koda.setupVisto", "1"); })
          .catch(() => {});
    });
    refresh();
    loadStored();
    const un = listen<{ localId: string; kind: string; data: any }>("engine-event", ({ payload }) => {
      const { localId, kind, data } = payload;
      const s = store.current.get(localId);
      if (!s) return;
      const adapter = adapterOf(s.engine);
      if (kind === "stderr") {
        const buf = stderr.current.get(localId) ?? [];
        buf.push(String(data));
        stderr.current.set(localId, buf.slice(-20));
        return;
      }
      if (kind === "exit") {
        soltarNavegador(localId);
        adapter.onExit?.(s);
        const errs = stderr.current.get(localId) ?? [];
        stderr.current.delete(localId);
        const agora = !!s.fila?.some((m) => m.agora); // parado pelo "enviar agora": não é erro
        const crashed = !agora && data.code !== 0 && data.code != null;
        const maq = rotuloDaPasta(s.cwd);
        if (maq && (data.code === 255 || data.code === 97)) {
          // ssh sai com 255 quando a conexão cai ou não abre; 97 = pasta não existe lá (research §3).
          const texto = data.code === 97
            ? `A pasta desta sessão não existe mais em ${maq}.`
            : `Conexão perdida com ${maq}${errs.length ? `: ${tipoDoErro(errs.join("\n")).mensagem}` : "."} Envie uma mensagem para reconectar e continuar de onde parou.`;
          const ativa = s.status !== "idle";
          patch(localId, (x) => ({ ...x, live: false, status: "idle", recapPedido: undefined, entreTurnos: undefined, fila: devolver(x.fila, () => crypto.randomUUID()), streaming: "", thinkBuf: "", items: [...x.items, { kind: "notice", tone: "error", text: texto }] }));
          if (ativa) notify(localId, data.code === 97 ? { kind: "error", text: texto } : { kind: "connection" });
          save(localId);
          return;
        }
        if (crashed && s.status !== "idle") notify(localId, { kind: "error", text: `${adapter.label} encerrou${errs.length ? ": " + errs.slice(-2).join(" ") : ""}` });
        patch(localId, (x) => ({
          ...x, live: false, status: "idle", recapPedido: undefined, entreTurnos: undefined, fila: devolver(x.fila, () => crypto.randomUUID()), streaming: "", thinkBuf: "",
          items: crashed || (!agora && x.status !== "idle" && errs.length)
            ? [...x.items, { kind: "notice", tone: "error", text: `${adapter.label} encerrou${data.code != null ? ` (código ${data.code})` : ""}${errs.length ? ":\n" + errs.slice(-8).join("\n") : ""}` }]
            : x.items,
        }));
        save(localId);
        if (agora) setTimeout(() => proximaRef.current(localId), 50);
        return;
      }
      const fx: Effects = {};
      const gastoAntes = s.gasto;
      patch(localId, (x) => {
        const next = adapter.onLine(x, data, fx, ctxFor(localId));
        const fora = selectedRef.current !== localId || !document.hasFocus() || viewRef.current !== "chat";
        return fx.turnEnded && fora ? { ...next, unread: true } : next;
      });
      entregarFilaRef.current(localId);
      if (fx.usage) guardarUso(adapter.id, fx.usage);
      const depois = store.current.get(localId);
      if (depois?.gasto && depois.gasto !== gastoAntes) guardarGasto(depois, gastoAntes, separar(depois.cwd).path);
      if (fx.turnEnded && adapter.id === "codex") setTimeout(() => { lerUsoCodex(); lerGastoCodex(localId); }, 1500);
      if (fx.notify) notify(localId, fx.notify);
      if (fx.turnEnded) { soltarNavegador(localId); save(localId); setTimeout(() => proximaRef.current(localId), 50); }
    });
    return () => { un.then((f) => f()); };
  }, [refresh, loadStored, patch, notify, ctxFor, save, commit]);

  // O agente no navegador do projeto (specs/031): quem está usando, e site novo esperando a pessoa.
  useEffect(() => {
    const a = listen<{ localId: string; pasta: string; acao: string }>("navegador-agente", ({ payload: { localId, pasta, acao } }) => {
      const s = store.current.get(localId);
      if (!s || s.status === "idle") return;
      agenteUsando(pasta, { localId, quem: adapterOf(s.engine).label, acao });
      // Na primeira vez a página aparece sozinha; depois vale o que a pessoa escolher.
      if (navMostrados.has(localId)) return;
      navMostrados.add(localId);
      navAbertos.add(localId);
      window.dispatchEvent(new CustomEvent("koda-navegador", { detail: localId }));
    });
    const b = listen<{ id: string; localId: string; site: string }>("navegador-pedido", ({ payload: { id, localId, site } }) => {
      const s = store.current.get(localId);
      // "Sem travas" é a escolha da pessoa de não ser perguntada.
      if (!s || s.status === "idle") { decidirSite(id, "deny").catch(() => {}); return; }
      if (/^bypass/.test(s.permissionMode ?? "")) { decidirSite(id, "allow").catch(() => {}); return; }
      const requestId = idDoPedido(id), input = { url: site };
      patch(localId, (x) => {
        const f = flush(x);
        return { ...f, status: "waiting", items: [...f.items, { kind: "permission", requestId, toolName: USAR_SITE, input, canAlways: true }] };
      });
      notify(localId, { kind: "permission", tool: USAR_SITE, input, requestId });
    });
    const c = listen<{ id: string; localId: string }>("navegador-pedido-fim", ({ payload: { id, localId } }) => {
      if (store.current.has(localId)) patch(localId, (x) => {
        const items = x.items.map((i) => (i.kind === "permission" && i.requestId === idDoPedido(id) && !i.resolved ? { ...i, resolved: "deny" as const } : i));
        return { ...x, items, status: x.status === "waiting" && !items.some((i) => i.kind === "permission" && !i.resolved) ? "running" : x.status };
      });
    });
    return () => { for (const u of [a, b, c]) u.then((f) => f()); };
  }, [patch, notify]);

  // Atalhos globais.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "n") { e.preventDefault(); setShowNewCmp(true); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") { e.preventDefault(); novaSessao(); }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") { e.preventDefault(); setView("settings"); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /** Lê o histórico da sessão, se ainda não foi lido. */
  const carregar = useCallback(async (id: string) => {
    const s = store.current.get(id);
    if (!s || s.loaded || !s.path) return;
    try {
      const rows = await invoke<any[]>("load_session", { path: s.path });
      patch(id, (x) => (x.loaded ? x : { ...x, loaded: true, items: claudeHistoryToItems(rows) }));
    } catch (e) {
      patch(id, (x) => ({ ...x, loaded: true, items: [{ kind: "notice", tone: "error", text: String(e) }] }));
    }
  }, [patch]);

  const select = useCallback(async (id: string) => {
    setSelected(id);
    setView("chat");
    const s = store.current.get(id);
    if (!s) return;
    if (s.unread) patch(id, (x) => ({ ...x, unread: false }));
    await carregar(id);
  }, [patch, carregar]);


  // Comandos "/" ao abrir a conversa: o agente só sobe na primeira mensagem, e até lá a lista seria a guardada.
  const listados = useRef(new Set<string>());
  useEffect(() => {
    const s = selected ? store.current.get(selected) : undefined;
    const listar = s && adapterOf(s.engine).listarComandos;
    if (!s || !listar || s.live || listados.current.has(s.localId)) return;
    const id = s.localId;
    listados.current.add(id);
    listar(s)
      .then((commands) => {
        if (!commands.length) { listados.current.delete(id); return; }
        cacheCommands(s.engine, commands);
        // Se o agente subiu nesse meio-tempo, vale a lista que ele mandou.
        patch(id, (x) => (x.live && x.commands?.length ? x : { ...x, commands }));
      })
      .catch(() => listados.current.delete(id)); // sem a consulta, fica a lista guardada
  }, [selected, sessions.length, patch]);

  const start = useCallback(async (id: string) => {
    const s = store.current.get(id)!;
    const adapter = adapterOf(s.engine);
    const cfg = getSettings().engines[s.engine];
    const r = remoteDe(s.cwd);
    if (!r.maquina) await prepararAgente(id, s.cwd);
    const { program, args } = adapter.command(s, cfg);
    const nav = acessoDe(id);
    if (r.maquina) {
      // Na máquina remota: o programa é o que o teste encontrou lá (o caminho local não vale).
      const p = programaRemoto(program, r.maquina.bins ?? {});
      await invoke("start_process", {
        opts: { localId: id, program: p.programa, args, cwd: r.path, env: parseEnv(cfg.env, r.maquina.home || "~"), remote: r.remote },
      });
    } else {
      await invoke("start_process", {
        opts: { localId: id, program, args, cwd: s.cwd, env: { ...parseEnv(cfg.env, homeRef.current), ...(nav ? { [VARIAVEL]: nav.segredo } : {}) } },
      });
    }
    patch(id, (x) => ({ ...x, live: true, nova: undefined, reiniciar: undefined }));
    adapter.onStarted?.(store.current.get(id)!, ctxFor(id));
  }, [patch, ctxFor]);

  /** Entrega o texto ao agente (a mensagem já está na tela). */
  const entregar = useCallback(async (id: string, text: string, imagens?: NaFila["imagens"], msg?: string) => {
    patch(id, (x) => ({ ...x, status: "running", ritmo: undefined, updatedMs: Date.now(), turnStartMs: Date.now() }));
    try {
      const antes = store.current.get(id)!;
      // Reinício pedido por uma troca de modelo ou modo: retoma a mesma conversa no processo novo.
      if (antes.live && antes.reiniciar) {
        await invoke("stop_process", { localId: id, silencioso: true });
        patch(id, (x) => ({ ...x, live: false }));
      }
      if (!store.current.get(id)!.live) await start(id);
      const s = store.current.get(id)!;
      adapterOf(s.engine).send(s, text, ctxFor(id), imagens, msg);
      save(id);
    } catch (e) {
      patch(id, (x) => ({ ...x, status: "idle", items: [...x.items, { kind: "notice", tone: "error", text: String(e) }] }));
    }
  }, [patch, start, ctxFor, save]);

  /** Põe a mensagem na conversa e manda (ou segura durante a preparação do worktree). */
  const despachar = useCallback((id: string, m: NaFila) => {
    const s = store.current.get(id)!;
    const esperando = s.prep && !s.prep.seguir && (s.prep.estado === "copiando" || s.prep.estado === "rodando");
    patch(id, (x) => ({
      ...x, updatedMs: Date.now(),
      title: x.title === "Nova sessão" ? (m.resumo ?? (m.mostrado || m.anexos[0]?.nome || x.title)).slice(0, 60) : x.title,
      items: [...x.items, { kind: "user", text: m.mostrado, resumo: m.resumo, anexos: m.anexos.length ? m.anexos : undefined }],
      rascunho: undefined,
      sugestao: undefined,
      recap: undefined,
      prep: esperando && x.prep ? { ...x.prep, fila: [...(x.prep.fila ?? []), m.enviado] } : x.prep,
    }));
    // Durante a preparação a mensagem espera (specs/006, FR-004).
    if (!esperando) entregar(id, m.enviado, m.imagens, m.id);
  }, [patch, entregar]);

  /** Passa ao agente ocupado o que ele já pode receber: ele lê na próxima pausa (specs/028). */
  const entregarFila = useCallback((id: string) => {
    for (;;) {
      const s = store.current.get(id);
      const m = s && proximaParaEntregar(s);
      if (!s || !m) return;
      patch(id, (x) => ({ ...x, fila: x.fila?.map((y) => (y.id === m.id ? { ...y, entregue: true } : y)) }));
      adapterOf(s.engine).send(s, m.enviado, ctxFor(id), m.imagens, m.id);
    }
  }, [patch, ctxFor]);
  entregarFilaRef.current = entregarFila;

  /** Com o agente ocupado a mensagem entra na fila (specs/013, História 2). */
  const enfileirarOuDespachar = useCallback((id: string, m: NaFila) => {
    const s = store.current.get(id)!;
    if (s.status === "idle") { despachar(id, m); return; }
    patch(id, (x) => ({ ...x, fila: [...(x.fila ?? []), m] }));
    entregarFila(id);
  }, [patch, despachar, entregarFila]);

  const send = useCallback((id: string, text: string, resumo?: string) => {
    enfileirarOuDespachar(id, { id: crypto.randomUUID(), mostrado: text, enviado: text, resumo, imagens: [], anexos: [] });
  }, [enfileirarOuDespachar]);

  const agoraRef = useRef<(id: string, msg?: string) => void>(() => {});
  /** Mensagem vinda da caixa: anexos e textos colados. Devolve o motivo se não der para enviar. */
  const enviarRascunho = useCallback((id: string, r: Rascunho, agora?: boolean): string | void => {
    const s = store.current.get(id)!;
    const adapter = adapterOf(s.engine);
    // /effort não vai ao Claude: muda o nível da sessão (vale no próximo processo, como o modelo).
    const comando = lerComandoEffort(r.texto);
    if (comando) {
      if ("erro" in comando) return comando.erro;
      if (s.engine !== "claude") return "O effort só existe nas sessões do Claude.";
      patch(id, (x) => ({
        ...x,
        effort: comando.nivel ?? undefined,
        reiniciar: x.live ? true : x.reiniciar,
        items: [...x.items, { kind: "notice", tone: "info", text: mensagemEffort(comando.nivel) }],
      }));
      return;
    }
    const remota = !!remoteDe(s.cwd).remote;
    if (remota && r.anexos.some((a) => a.tipo !== "imagem" || !adapter.imagens))
      return "Sessão em máquina remota: os arquivos deste computador não existem lá. Só imagens no Claude.";
    const idMsg = crypto.randomUUID();
    const montar = async () => {
      // Imagem colada num agente que só lê arquivo: grava e manda o caminho.
      const anexos = await Promise.all(r.anexos.map(async (a) =>
        a.tipo === "imagem" && !adapter.imagens && !a.caminho && a.dados
          ? { ...a, caminho: await invoke<string>("salvar_anexo", { nome: a.nome, dados: a.dados }) }
          : a));
      const m = montarEnvio({ ...r, anexos }, !!adapter.imagens);
      const vistos: AnexoEnviado[] = await Promise.all(anexos.map(async (a) => ({
        nome: a.nome, tipo: a.tipo, miniatura: a.dados && a.mime ? await miniatura(a.mime, a.dados) : undefined,
      })));
      enfileirarOuDespachar(id, { id: idMsg, mostrado: m.mostrado, enviado: m.enviado, imagens: m.imagens, anexos: vistos });
      if (agora) agoraRef.current(id, idMsg);
    };
    montar().catch((e) => patch(id, (x) => ({ ...x, items: [...x.items, { kind: "notice", tone: "error", text: `Não consegui enviar: ${e}` }] })));
  }, [enfileirarOuDespachar, patch]);

  // Resumo de onde parou (specs/026): pedido enquanto a pessoa está longe, para já estar pronto quando ela voltar.
  const longe = useRef(new Map<string, number>());
  const usosRef = useRef(usos);
  usosRef.current = usos;
  useEffect(() => {
    const ver = () => {
      const agora = Date.now();
      const naTela = !document.hidden && document.hasFocus() && viewRef.current === "chat" ? selectedRef.current : undefined;
      for (const s of store.current.values()) {
        if (!s.live || s.localId === naTela) { longe.current.delete(s.localId); continue; }
        if (!longe.current.has(s.localId)) longe.current.set(s.localId, agora);
        const adapter = adapterOf(s.engine);
        if (!adapter.pedirRecap || getSettings().recap === false) continue;
        const pct = Math.max(0, ...(usosRef.current[s.engine]?.janelas ?? []).filter((j) => !j.renovaEm || j.renovaEm * 1000 > agora).map((j) => j.pct));
        if (!devePedirRecap(s, longe.current.get(s.localId), pct, agora)) continue;
        const id = s.localId;
        patch(id, (x) => ({ ...x, recapPedido: true, recapDe: x.updatedMs }));
        adapter.pedirRecap(s, ctxFor(id)).catch(() => patch(id, (x) => ({ ...x, recapPedido: undefined })));
      }
    };
    const t = setInterval(ver, 15_000);
    return () => clearInterval(t);
  }, [patch, ctxFor]);

  /** "Tarefa nova?": o Claude limpa a conversa; os outros agentes ganham uma sessão nova igual. */
  const tarefaNova = (id: string) => {
    const s = store.current.get(id)!;
    if (s.engine === "claude") send(id, "/clear");
    else create({ engine: s.engine, cwd: s.cwd, model: s.model, permissionMode: s.permissionMode, branch: s.branch ?? undefined });
  };

  const tirarDaFila = useCallback((id: string, msg: string) => {
    const s = store.current.get(id);
    // Já está com o agente: ela sai quando ele confirmar que não a leu.
    if (s?.live && s.fila?.some((m) => m.id === msg && m.entregue)) adapterOf(s.engine).cancelarMensagem?.(s, msg, ctxFor(id));
    else patch(id, (x) => tirar(x, msg));
  }, [patch, ctxFor]);

  /** Manda a próxima da fila, se o agente estiver livre. */
  const proximaDaFila = useCallback((id: string) => {
    const s = store.current.get(id);
    const m = s?.fila?.[0];
    if (!s || !m || s.status !== "idle" || temEntregue(s)) return;
    patch(id, (x) => ({ ...x, fila: x.fila?.slice(1) }));
    despachar(id, m);
  }, [patch, despachar]);
  proximaRef.current = proximaDaFila;

  /** Solta as mensagens que esperavam a preparação. */
  const soltarFila = useCallback((id: string, seguir = false) => {
    const fila = store.current.get(id)?.prep?.fila ?? [];
    patch(id, (x) => (x.prep ? { ...x, prep: { ...x.prep, fila: [], seguir: seguir || x.prep.seguir } } : x));
    if (fila.length) entregar(id, fila.join("\n\n"));
  }, [patch, entregar]);

  /** Copia os arquivos locais e roda a preparação no terminal da sessão (specs/006, FR-001/002). */
  const preparar = useCallback(async (id: string, raiz: string, prep: Preparacao) => {
    const setPrep = (p: Partial<NonNullable<Session["prep"]>>) => patch(id, (x) => ({ ...x, prep: { ...(x.prep ?? { estado: "copiando" }), ...p } }));
    setPrep({ estado: "copiando", erro: undefined, comando: prep.preparar || undefined });
    const cwd = store.current.get(id)!.cwd;
    let copiados: string[] = [];
    try { copiados = await copiarArquivos(raiz, cwd, prep.copiar); } catch (e) {
      setPrep({ estado: "falhou", erro: `Não consegui copiar os arquivos: ${String(e).replace(/^Error: /, "")}` });
      return;
    }
    if (!prep.preparar) { setPrep({ estado: "ok", copiados }); soltarFila(id); return; }
    setPrep({ estado: "rodando", copiados });
    const tab = `${id}-prep`;
    const tabs = termTabs.get(id) ?? [`${id}-1`];
    if (!tabs.includes(tab)) termTabs.set(id, [tab, ...tabs.filter((t) => t !== tab)]);
    abrirAba.set(id, tab);
    window.dispatchEvent(new CustomEvent("koda-term", { detail: { localId: id, tab } }));
    rodarEsperando(tab, cwd, prep.preparar, (codigo) => {
      if (codigo === 0) { setPrep({ estado: "ok" }); soltarFila(id); }
      else setPrep({ estado: "falhou", erro: `A preparação terminou com erro (código ${codigo}). Veja a aba Preparação do terminal.` });
    });
  }, [patch, soltarFila]);

  const create = useCallback((o: NewSessionOpts, navegar = true): string => {
    // Sessão nova num projeto escondido: ele volta para a lista (specs/005).
    if (getSettings().sidebar?.escondidos?.includes(o.cwd))
      updateSettings((x) => ({ ...x, sidebar: { ...(x.sidebar ?? {}), escondidos: (x.sidebar?.escondidos ?? []).filter((c) => c !== o.cwd) } }));
    const id = crypto.randomUUID();
    store.current.set(id, {
      localId: id, engine: o.engine, cwd: o.cwd, branch: o.branch, updatedMs: Date.now(), items: [],
      title: o.issue ? tituloDaSessao(o.issue.vinculada.numero, o.issue.vinculada.titulo) : "Nova sessão",
      issue: o.issue?.vinculada, rascunho: o.issue?.mensagem,
      streaming: "", thinkBuf: "", status: "idle", live: false, loaded: true,
      model: o.model, permissionMode: o.permissionMode, unread: false, nova: true,
    });
    commit();
    if (navegar) {
      setShowNew(false);
      setSelected(id);
      setView("chat");
    }
    if (o.prep) preparar(id, o.prep.raiz, o.prep.prep);
    // Avisar na issue (specs/009, FR-005): comentário + responsável, com a conta do gh.
    if (o.issue?.avisar) {
      const n = o.issue.vinculada.numero;
      avisarNaIssue(o.cwd, n, o.branch).then((e) => setCmpAviso(e ? { tone: "error", text: `Não consegui avisar na issue #${n}: ${e}` } : { tone: "info", text: `Issue #${n}: comentei e atribuí a você.` }));
    }
    return id;
  }, [commit, preparar]);

  /** Cria o worktree de um participante, prepara e manda a tarefa (specs/007, FR-001). */
  const lancar = useCallback(async (c: Comparacao, p: Participante) => {
    const nome = nomeDoWorktree(c.tarefa, c.id, p, c.participantes);
    const marcar = (f: (x: Participante) => Participante) => mudarComparacao(c.id, (x) => ({ ...x, participantes: x.participantes.map((y) => (y.id === p.id ? f(y) : y)) }));
    marcar((x) => ({ ...x, espera: undefined, erro: undefined }));
    const wt = await createWorktree(c.raiz, nome);
    if (!wt.ok) { marcar((x) => ({ ...x, erro: `Não consegui criar o worktree: ${wt.error}` })); return; }
    marcar((x) => ({ ...x, cwd: wt.path, branch: wt.branch }));
    const prep = await carregarPreparacao(c.raiz).catch(() => null);
    // Só o preparo que a pessoa confirmou (salvo no Koda ou no repositório); o sugerido nunca roda sozinho.
    const temPrep = !!prep && prep.origem !== "sugerida" && (prep.prep.preparar !== "" || prep.prep.copiar.length > 0);
    const cfg = getSettings().engines[p.engine];
    const id = create({
      engine: p.engine, cwd: wt.path, model: p.model || cfg.defaultModel, permissionMode: cfg.defaultMode, branch: wt.branch,
      prep: temPrep ? { raiz: c.raiz, prep: prep!.prep } : undefined,
      issue: c.issue ? { vinculada: c.issue, mensagem: "", avisar: false } : undefined,
    }, false);
    send(id, c.tarefa);
  }, [create, send]);

  /** Passo do Spec Kit (specs/011): na sessão da feature ou numa nova, com qualquer agente. */
  const passoSdd = useCallback(async (raiz: string, passo: Passo, args: string, engine: EngineId, localId?: string): Promise<string> => {
    let id = localId && store.current.has(localId) ? localId : undefined;
    if (!id) {
      const cfg = getSettings().engines[engine];
      id = create({ engine, cwd: raiz, model: cfg.defaultModel, permissionMode: cfg.defaultMode }, false);
    }
    const s = store.current.get(id)!;
    const skill = s.engine === "claude" ? null : await lerSkill(raiz, passo);
    const m = mensagemDoPasso(passo, s.engine, args, skill);
    send(id, m.texto, m.resumo);
    return id;
  }, [create, send]);

  /** Instala o Spec Kit no terminal de uma sessão do projeto, à vista (specs/011, História 4). */
  const instalarSdd = useCallback((raiz: string): boolean => {
    const s = [...store.current.values()].filter((x) => x.cwd === raiz || x.cwd.startsWith(raiz + "/")).sort((a, b) => b.updatedMs - a.updatedMs)[0];
    if (!s) return false;
    const tab = `${s.localId}-sdd`;
    const tabs = termTabs.get(s.localId) ?? [`${s.localId}-1`];
    if (!tabs.includes(tab)) termTabs.set(s.localId, [tab, ...tabs.filter((t) => t !== tab)]);
    abrirAba.set(s.localId, tab);
    rodarNoTerminal(tab, raiz, COMANDO_INSTALAR);
    setSelected(s.localId);
    setView("chat");
    window.dispatchEvent(new CustomEvent("koda-term", { detail: { localId: s.localId, tab } }));
    return true;
  }, []);

  const comparar = useCallback((n: NovaComparacao) => {
    const c: Comparacao = { id: crypto.randomUUID().replace(/-/g, ""), tarefa: n.tarefa, raiz: n.raiz, origem: n.origem, base: n.base, participantes: n.participantes, criadaMs: Date.now(), issue: n.issue };
    if (n.issue && n.avisar) {
      const num = n.issue.numero;
      avisarNaIssue(n.raiz, num).then((e) => setCmpAviso(e ? { tone: "error", text: `Não consegui avisar na issue #${num}: ${e}` } : { tone: "info", text: `Issue #${num}: comentei e atribuí a você.` }));
    }
    guardarComparacoes([c, ...listarComparacoes()]);
    setShowNewCmp(false);
    setCmpSel(c.id);
    setView("compare");
    for (const p of c.participantes) if (!p.espera) lancar(c, p);
  }, [lancar]);

  const answer = useCallback((id: string, requestId: string, choice: "allow" | "always" | "deny", via?: "aviso" | "fila" | "telinha", respostas?: Record<string, string>) => {
    const s = store.current.get(id);
    const item = s?.items.find((i) => i.kind === "permission" && i.requestId === requestId);
    if (!s || !item || item.kind !== "permission" || item.resolved) return;
    patch(id, (x) => ({
      ...x,
      status: x.items.some((i) => i.kind === "permission" && !i.resolved && i.requestId !== requestId) ? "waiting" : "running",
      items: x.items.map((i) => (i.kind === "permission" && i.requestId === requestId ? { ...i, resolved: choice, via, respostas } : i)),
    }));
    // Site novo no navegador: quem perguntou foi o Koda (specs/031).
    const nav = pedidoDoNavegador(requestId);
    if (nav) { decidirSite(nav, choice).catch((e) => patch(id, (x) => ({ ...x, items: [...x.items, { kind: "notice", tone: "error", text: String(e) }] }))); return; }
    try {
      // Pergunta com opções: a resposta vai junto no input (specs/012, FR-002).
      adapterOf(s.engine).answer(s, respostas ? { ...item, input: { ...item.input, answers: respostas } } : item, choice, ctxFor(id));
    } catch (e) {
      patch(id, (x) => ({ ...x, items: [...x.items, { kind: "notice", tone: "error", text: String(e) }] }));
    }
  }, [patch, ctxFor]);

  const interrupt = useCallback((id: string) => {
    const s = store.current.get(id);
    if (!s?.live) return;
    if (adapterOf(s.engine).interrupt(s, ctxFor(id)) === "kill") invoke("stop_process", { localId: id });
  }, [ctxFor]);

  /** "Enviar agora" (Ctrl+Enter): para o que o agente está fazendo e ele já segue com a mensagem (specs/028). */
  const enviarAgora = useCallback((id: string, msg?: string) => {
    const alvo = msg ?? store.current.get(id)?.fila?.[0]?.id;
    const s = store.current.get(id);
    if (!s || !alvo || !s.fila?.some((m) => m.id === alvo)) return; // livre, já foi direto
    patch(id, (x) => ({ ...x, fila: adiantar(x.fila, alvo) }));
    if (s.status === "idle") proximaRef.current(id);
    else interrupt(id);
  }, [patch, interrupt]);
  agoraRef.current = enviarAgora;

  /** Encerrar tira a sessão de Ativas e também da tela; a conversa continua no projeto, para retomar. */
  const encerrar = useCallback(async (id: string) => {
    try {
      await invoke("stop_process", { localId: id });
      setSelected((x) => (x === id ? undefined : x));
    } catch (e) {
      patch(id, (x) => ({ ...x, items: [...x.items, { kind: "notice", tone: "error", text: `Não consegui encerrar: ${e}` }] }));
    }
  }, [patch]);

  const setOption = useCallback((id: string, key: "model" | "permissionMode", value: string) => {
    patch(id, (x) => ({ ...x, [key]: value }));
    const s = store.current.get(id)!;
    const adapter = adapterOf(s.engine);
    if (s.live) {
      if (comoAplicar(adapter, key, value) === "na-hora") adapter.setOption?.(s, key, value, ctxFor(id));
      else patch(id, (x) => ({ ...x, reiniciar: true }));
    }
    save(id);
  }, [patch, ctxFor, save]);

  // Número de sessões esperando a pessoa: ícone da barra de tarefas e título (specs/004, FR-011).
  useEffect(() => { mostrarNumero(pendencias(sessions)); }, [sessions]);

  // Atualização do Koda (specs/021): procura sozinha e só reinicia com os agentes parados.
  useEffect(() => iniciarAtualizacao(), []);
  useEffect(() => { sessoesMudaram(sessions); }, [sessions]);

  // Clique no aviso: abre a sessão (FR-006).
  useEffect(() => ouvirCliques((id) => {
    if (id.startsWith("cmp:")) { setCmpSel(id.slice(4)); setView("compare"); return; }
    if (store.current.has(id)) select(id);
  }), [select]);

  // Fila de pedidos esperando em todas as sessões (specs/010, História 3).
  const pedidos = useMemo(() => pendentes(sessions, (c) => { try { return remoteDe(c).path; } catch { return c; } }), [sessions]);

  // Botões do aviso de pedido (specs/010): responde sem abrir o Koda; pedido já respondido,
  // arriscado ou "Abrir" só traz a sessão para frente (FR-003/FR-004).
  useEffect(() => ouvirAcoes((chave, acao) => {
    const k = lerChave(chave);
    const s = k && store.current.get(k.localId);
    if (!k || !s) return;
    const item = s.items.find((i) => i.kind === "permission" && i.requestId === k.requestId);
    const aberto = item?.kind === "permission" && !item.resolved;
    let pasta = s.cwd;
    try { pasta = remoteDe(s.cwd).path; } catch { /* usa como está */ }
    const risco = item?.kind === "permission" ? riscoDoPedido(item.toolName, item.input, pasta) : null;
    if (aberto && (acao === "deny" || (acao === "allow" && !risco))) {
      answer(k.localId, k.requestId, acao, "aviso");
      return;
    }
    invoke("focus_main").catch(() => {});
    select(k.localId);
  }), [answer, select]);

  // Voltar para a janela: a sessão aberta deixa de contar como "não lida".
  useEffect(() => {
    const f = () => {
      const id = selectedRef.current;
      if (id && viewRef.current === "chat" && store.current.get(id)?.unread) patch(id, (x) => ({ ...x, unread: false }));
    };
    window.addEventListener("focus", f);
    return () => window.removeEventListener("focus", f);
  }, [patch]);

  // Painel flutuante (specs/013, História 7): manda o que está rodando quando muda.
  const painel = useMemo(() => JSON.stringify(linhasDoPainel(sessions, (c) => { try { return remoteDe(c).path; } catch { return c; } })), [sessions]);
  const painelRef = useRef(painel);
  painelRef.current = painel;
  useEffect(() => { emit("painel-estado", JSON.parse(painel)).catch(() => {}); }, [painel]);
  useEffect(() => {
    const a = listen("painel-pronto", () => { emit("painel-estado", JSON.parse(painelRef.current)).catch(() => {}); });
    const b = listen<string>("painel-abrir", ({ payload }) => { invoke("focus_main").catch(() => {}); select(payload); });
    // Permitir/Negar pela telinha: confere de novo aqui (pedido ainda aberto e não arriscado).
    const c = listen<{ id: string; requestId: string; escolha: "allow" | "deny" }>("painel-responder", ({ payload }) => {
      const s = store.current.get(payload.id);
      const item = s?.items.find((i) => i.kind === "permission" && i.requestId === payload.requestId);
      if (!s || item?.kind !== "permission" || item.resolved) return;
      let pasta = s.cwd;
      try { pasta = remoteDe(s.cwd).path; } catch { /* usa como está */ }
      if (payload.escolha === "allow" && riscoDoPedido(item.toolName, item.input, pasta)) return;
      answer(payload.id, payload.requestId, payload.escolha, "telinha");
    });
    return () => { a.then((f) => f()); b.then((f) => f()); c.then((f) => f()); };
  }, [select, answer]);
  // Página do celular (specs/017): mesmas funções que o app usa.
  usePonteCelular({
    sessoes: sessions, sessao: (id) => store.current.get(id), carregar,
    enviar: (id, t) => send(id, t), interromper: interrupt,
    modelo: (id, v) => setOption(id, "model", v), tirarDaFila,
    responder: (id, pedido, escolha, respostas) => answer(id, pedido, escolha, undefined, respostas),
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); alternarBolha(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const current = sessions.find((s) => s.localId === selected);

  // Terminais abertos direto numa máquina por SSH (specs/024).
  const [terminais, setTerminais] = useState<TermMaquina[]>([]);
  const [termSel, setTermSel] = useState<string>();
  const terminal = terminais.find((t) => t.id === termSel);
  const verTerminal = (id: string) => { setTermSel(id); setView("terminal"); };
  const novoTerminal = (idMaquina: string) => {
    const m = maquina(idMaquina);
    if (!m) return;
    const id = `maq-${crypto.randomUUID()}`;
    const n = proximoNumero(terminais.filter((t) => t.maquina === m.id).map((t) => t.n));
    setTerminais((l) => [...l, { id, maquina: m.id, n, cwd: juntar(m.id, m.home || "/") }]);
    verTerminal(id);
  };
  const fecharTerminal = (id: string) => {
    closeTerminal(id);
    setTerminais((l) => l.filter((t) => t.id !== id));
    if (id === termSel && view === "terminal") setView("chat");
  };

  // Janela pequena (specs/022).
  const { barra, alteracoes, compacto } = useArranjo();
  useTeclasDaBarra();
  useFocoDaGaveta(barra === "gaveta");

  return (
    <div className="app">
      <CelularAvisos onAbrir={() => setView("settings")} />
      <Sidebar
        sessions={sessions} selected={selected} home={home} usos={usos} view={view} modo={barra}
        onSelect={select} onNew={novaSessao} onNovoProjeto={() => setShowProjeto(true)} onRefresh={() => { refresh(); loadStored(); }}
        onView={(v) => setView(view === v ? "chat" : v)}
        comparacoes={comparacoes} cmpSel={view === "compare" ? cmpSel : null}
        onNewCmp={() => setShowNewCmp(true)} onCmp={(id) => { setCmpSel(id); setView("compare"); }}
        onMarca={gravarMarca} onPainel={() => alternarBolha().catch((e) => setCmpAviso({ tone: "error", text: `Não consegui abrir o ícone flutuante: ${e}` }))}
        pedidos={pedidos} onResponder={(p, c) => answer(p.localId, p.requestId, c, "fila")}
        terminais={terminais} termSel={view === "terminal" ? termSel : undefined}
        onNovoTerminal={novoTerminal} onTerminal={verTerminal} onFecharTerminal={fecharTerminal}
      />
      {barra === "gaveta" && <div className="fundo-gaveta" onClick={fecharGaveta} />}
      <main className={`main ${barra === "lado" ? "" : "sem-barra"} ${compacto ? "compacto" : ""}`} inert={barra === "gaveta"}>
        {barra !== "lado" && <BotaoBarra esperando={sessions.filter((s) => s.status === "waiting").length} />}
        {view === "compare" && comparacoes.some((c) => c.id === cmpSel) ? (
          <CompareView
            key={cmpSel!} c={comparacoes.find((c) => c.id === cmpSel)!} sessoes={sessions} home={home}
            onAbrir={select} onAnswer={answer} onSend={send}
            onChamar={(p) => { const c = listarComparacoes().find((x) => x.id === cmpSel); if (c) lancar(c, p); }}
            onAviso={(text, tone) => setCmpAviso({ text, tone })}
            onFechar={() => { mudarComparacao(cmpSel!, () => null); setView("chat"); }}
          />
        ) : view === "terminal" && terminal ? (
          <TerminalMaquina key={terminal.id} t={terminal} onNovo={() => novoTerminal(terminal.maquina)} onFechar={() => fecharTerminal(terminal.id)} />
        ) : view === "specs" ? (
          <SpecsView sessoes={sessions} home={home} cwdInicial={selected ? store.current.get(selected)?.cwd : undefined}
            onPasso={passoSdd} onAbrir={select} onInstalar={instalarSdd} onClose={() => setView("chat")} />
        ) : view === "uso" ? (
          <UsoView sessoes={sessions} home={home} onAbrir={select} onClose={() => setView("chat")} />
        ) : view === "setup" ? (
          <AgentsSetup home={home} onClose={() => { localStorage.setItem("koda.setupVisto", "1"); setView("chat"); }} />
        ) : view === "settings" ? (
          <SettingsView home={home} onClose={() => setView("chat")} onAgents={() => setView("setup")} />
        ) : view === "extensions" ? (
          <ExtensionsView home={home} onClose={() => setView("chat")} />
        ) : current ? (
          <Chat
            key={current.localId} s={current} alteracoes={alteracoes} compacto={compacto} home={home} showThinking={settings.showThinking}
            onSend={(t) => send(current.localId, t)}
            onEnviar={(r, agora) => enviarRascunho(current.localId, r, agora)}
            onAgora={(m) => enviarAgora(current.localId, m)}
            onTirarDaFila={(m) => tirarDaFila(current.localId, m)}
            onFila={() => proximaDaFila(current.localId)}
            onTarefaNova={() => tarefaNova(current.localId)}
            onMarca={(m) => gravarMarca(current.localId, m)}
            onAnswer={(r, c, resp) => answer(current.localId, r, c, undefined, resp)}
            onInterrupt={() => interrupt(current.localId)}
            onStop={() => invoke("stop_process", { localId: current.localId })}
            onEncerrar={() => encerrar(current.localId)}
            onOption={(k, v) => setOption(current.localId, k, v)}
            onNotice={(text, tone) => patch(current.localId, (x) => ({ ...x, items: [...x.items, { kind: "notice", tone, text }] }))}
            onPreparar={(raiz, p) => preparar(current.localId, raiz, p)}
            cmp={comparacoes.find((c) => c.participantes.some((p) => p.cwd === current.cwd))}
            onVoltarCmp={(id) => { setCmpSel(id); setView("compare"); }}
            onSeguir={() => soltarFila(current.localId, true)}
            onFecharPrep={() => patch(current.localId, (x) => ({ ...x, prep: undefined }))}
            onCancelarPrep={() => {
              invoke("pty_write", { id: `${current.localId}-prep`, data: "\x03" }).catch(() => {});
              patch(current.localId, (x) => (x.prep ? { ...x, prep: { ...x.prep, estado: "falhou", erro: "Preparação cancelada." } } : x));
            }}
          />
        ) : (
          <div className="empty">
            <KodaFace estado="pronto" size={72} />
            <h2>Escolha uma sessão ou crie uma nova</h2>
            <p>Claude, Codex, Antigravity e OpenCode no mesmo lugar, quantas sessões quiser em paralelo.</p>
            <button className="btn primary" onClick={() => novaSessao()}><Plus size={15} /> Nova sessão</button>
            <span className="kbd-hint"><kbd>Ctrl</kbd>+<kbd>N</kbd> nova sessão · <kbd>Ctrl</kbd>+<kbd>,</kbd> configurações</span>
          </div>
        )}
      </main>
      {showProjeto && (
        <NewProject pai={localStorage.getItem("koda.projetos.pai") || home} onClose={() => setShowProjeto(false)}
          onCriado={(pasta, aviso) => {
            updateSettings((x) => ({ ...x, sidebar: { ...(x.sidebar ?? {}), projetos: [...new Set([...(x.sidebar?.projetos ?? []), pasta])] } }));
            localStorage.setItem("koda.projetos.pai", pasta.slice(0, pasta.lastIndexOf("/")));
            setShowProjeto(false);
            if (aviso) setCmpAviso({ tone: "error", text: aviso });
            novaSessao(pasta);
          }} />
      )}
      {showNew && <NewSession key={pastaNova ?? ""} pasta={pastaNova} onNovoProjeto={() => { setShowNew(false); setShowProjeto(true); }} home={home} sessoes={sessions} onCreate={(o) => { create(o); }} onAbrirSessao={(id) => { setShowNew(false); select(id); }} onClose={() => setShowNew(false)} />}
      {showNewCmp && (
        <NewCompare home={home} cwdInicial={selected ? store.current.get(selected)?.cwd : undefined}
          onCreate={comparar} onClose={() => setShowNewCmp(false)} onAgentes={() => { setShowNewCmp(false); setView("setup"); }} />
      )}
      {cmpAviso && (
        <div className={`toast cmp-toast ${cmpAviso.tone === "error" ? "bad" : "ok"}`} onClick={() => setCmpAviso(null)}>{cmpAviso.text}</div>
      )}
    </div>
  );
}

/** Abas de terminal por sessão (sobrevivem à troca de sessão). */
const termTabs = new Map<string, string[]>();
/** Aba que a preparação pediu para abrir, até a tela da sessão montar. */
const abrirAba = new Map<string, string>();
/** Comando de rodar em andamento por sessão (specs/006). */
const rodando = new Map<string, { porta: number; urls: string[]; parar: () => void }>();

function PrepBanner({ s, onVer, onCancelar, onTentar, onSeguir, onFechar }: {
  s: Session; onVer: () => void; onCancelar: () => void; onTentar: () => void; onSeguir: () => void; onFechar: () => void;
}) {
  const p = s.prep!;
  const fila = p.fila?.length ?? 0;
  const copiados = p.copiados?.length ? `Copiados: ${p.copiados.join(", ")}.` : "";
  // "Pronto" some sozinho depois de um tempo.
  useEffect(() => {
    if (p.estado !== "ok") return;
    const t = setTimeout(onFechar, 12000);
    return () => clearTimeout(t);
  }, [p.estado]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`prep-banner ${p.estado}`}>
      {p.estado === "copiando" && <><Loader2 size={14} className="spin" /> <span>Copiando arquivos locais para o worktree…</span></>}
      {p.estado === "rodando" && <><Loader2 size={14} className="spin" /> <span>Preparando o worktree: <code>{p.comando}</code>{fila > 0 && !p.seguir ? ` · ${fila === 1 ? "1 mensagem espera" : `${fila} mensagens esperam`}` : ""}</span></>}
      {p.estado === "ok" && <><Check size={14} /> <span>Worktree pronto. {copiados}</span></>}
      {p.estado === "falhou" && <><AlertCircle size={14} /> <span>{p.erro?.replace(" Veja a aba Preparação do terminal.", "")}</span></>}
      <span className="grow" />
      {p.estado === "rodando" && <>
        <button className="btn sm" onClick={onVer}>Ver terminal</button>
        {!p.seguir && <button className="btn sm" onClick={onSeguir}>{fila ? "Enviar agora" : "Não esperar"}</button>}
        <button className="btn sm" onClick={onCancelar}>Cancelar</button>
      </>}
      {p.estado === "falhou" && <>
        {p.comando && <button className="btn sm" onClick={onVer}>Ver terminal</button>}
        <button className="btn sm" onClick={onTentar}>Tentar de novo</button>
        <button className="btn sm" onClick={() => { onSeguir(); onFechar(); }}>Seguir sem ela</button>
      </>}
      {p.estado === "ok" && <button className="icon-btn sm" title="Fechar" onClick={onFechar}><X size={12} /></button>}
    </div>
  );
}
function usePref(key: string, init: string): [string, (v: string) => void] {
  const [v, setV] = useState(() => localStorage.getItem(key) ?? init);
  return [v, (n: string) => { localStorage.setItem(key, n); setV(n); }];
}

/** Conversas com o navegador à vista. Não fica guardado: abrir o Koda não abre navegadores. */
const navAbertos = new Set<string>();
/** Conversas em que o painel já abriu sozinho porque o agente usou o navegador. */
const navMostrados = new Set<string>();

function Chat({
  s, home, alteracoes, compacto, showThinking, onSend, onEnviar, onAgora, onTirarDaFila, onFila, onTarefaNova, onMarca, onAnswer, onInterrupt, onStop, onEncerrar, onOption, onNotice, onPreparar, onSeguir, onFecharPrep, onCancelarPrep, cmp, onVoltarCmp,
}: {
  s: Session;
  home: string;
  /** Onde cabem as alterações, e se o cabeçalho usa o menu "⋯" (specs/022). */
  alteracoes: "lado" | "cima";
  compacto: boolean;
  showThinking: boolean;
  onSend: (t: string) => void;
  onEnviar: (r: Rascunho, agora?: boolean) => string | void;
  onAgora: (msg?: string) => void;
  onTirarDaFila: (id: string) => void;
  onFila: () => void;
  onTarefaNova: () => void;
  onMarca: (m: Marca) => void;
  onAnswer: (requestId: string, c: "allow" | "always" | "deny", respostas?: Record<string, string>) => void;
  onInterrupt: () => void;
  onStop: () => void;
  /** Encerra o agente e fecha a conversa. */
  onEncerrar: () => void;
  onNotice: (text: string, tone: "info" | "error") => void;
  onOption: (k: "model" | "permissionMode", v: string) => void;
  onPreparar: (raiz: string, p: Preparacao) => void;
  onSeguir: () => void;
  onFecharPrep: () => void;
  onCancelarPrep: () => void;
  cmp?: Comparacao;
  onVoltarCmp: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [s.items, s.streaming, s.thinkBuf, s.fila]);

  // Mudar a largura quebra o texto em outro lugar: o que estava sendo lido continua à vista (specs/022).
  const ancora = useRef<Ancora | null>(null);
  const tamanho = useRef("");
  useEffect(() => {
    const el = scroller.current!;
    tamanho.current = medida(el);
    const ro = new ResizeObserver(() => {
      const m = medida(el);
      if (m === tamanho.current) return; // só chegou texto novo
      tamanho.current = m;
      manterRolagem(el, stick.current, ancora.current);
    });
    ro.observe(el);
    ro.observe(el.firstElementChild!);
    return () => ro.disconnect();
  }, []);

  // Selecionar já copia (specs/013, História 6).
  const [copiado, setCopiado] = useState(0);
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(0), 1200);
    return () => clearTimeout(t);
  }, [copiado]);
  const copiarSelecao = () => {
    if (getSettings().copiarAoSelecionar === false) return;
    const t = window.getSelection()?.toString() ?? "";
    if (t.trim()) navigator.clipboard.writeText(t).then(() => setCopiado(Date.now())).catch(() => {});
  };
  const [editarSessao, setEditarSessao] = useState(false);

  const items: Item[] = showThinking ? s.items : s.items.filter((i) => i.kind !== "thinking");

  const [showTerm, setShowTerm] = usePref("koda.showTerm", "0");
  const [showChanges, setShowChanges] = usePref("koda.showChanges", "0");
  const [termH, setTermH] = usePref("koda.termH", "260");
  // O terminal só pega o teclado depois que a pessoa mexe nele: ao trocar de sessão, digitar vai para a mensagem.
  const [focoTerm, setFocoTerm] = useState(false);
  const abrirTerm = () => { esconderCima(); setFocoTerm(true); setShowTerm("1"); };
  const alternarTerm = () => { if (showTerm === "1" && !cima) setShowTerm("0"); else abrirTerm(); };

  // Alterações ao lado ou por cima. O ajuste é no próprio desenho: o painel nunca desmonta ao mudar de lugar.
  const [porCima, setPorCima] = useState(false);
  const [jaPorCima, setJaPorCima] = useState(false);
  const [lugar, setLugar] = useState(alteracoes);
  if (lugar !== alteracoes) {
    const n = painelAoMudar(alteracoes, { ligado: showChanges === "1", porCima });
    setLugar(alteracoes);
    setPorCima(n.porCima);
    setJaPorCima(n.porCima);
    if (n.ligado !== (showChanges === "1")) setShowChanges(n.ligado ? "1" : "0");
  }
  // O navegador usa o mesmo lugar das alterações; enquanto ele está à vista, elas esperam (specs/030).
  const temNavegador = !!useNavegador().info?.pronto && !separar(s.cwd).machineId;
  const [navLigado, setNavLigado] = useState(() => navAbertos.has(s.localId));
  const verNavegador = navLigado && temNavegador;
  useEffect(() => {
    // Em janela estreita ele cobriria a conversa: a pessoa abre pelo globo.
    const f = (e: Event) => { if ((e as CustomEvent<string>).detail === s.localId && alteracoes === "lado") setNavLigado(true); };
    window.addEventListener("koda-navegador", f);
    return () => window.removeEventListener("koda-navegador", f);
  }, [s.localId, alteracoes]);
  const ligarNavegador = (v: boolean) => { if (v) navAbertos.add(s.localId); else navAbertos.delete(s.localId); setNavLigado(v); };
  const cima = alteracoes === "cima" && (porCima || verNavegador);
  const verAlteracoes = !verNavegador && (alteracoes === "cima" ? porCima : showChanges === "1");
  const esconderCima = () => { if (cima) { ligarNavegador(false); setPorCima(false); setTimeout(focarCaixa); } };
  const alternarAlteracoes = () => {
    if (verNavegador) {
      ligarNavegador(false);
      if (alteracoes === "lado") setShowChanges("1"); else { setPorCima(true); setJaPorCima(true); }
    } else if (alteracoes === "lado") setShowChanges(verAlteracoes ? "0" : "1");
    else if (cima) esconderCima();
    else { setPorCima(true); setJaPorCima(true); }
  };
  useEscPorCima(cima, esconderCima);
  const [, bump] = useState(0);
  const tabs = termTabs.get(s.localId) ?? (() => { const t = [`${s.localId}-1`]; termTabs.set(s.localId, t); return t; })();
  const [tabSel, setTabSel] = useState<Record<string, string>>({});
  const activeTab = tabs.includes(tabSel[s.localId]) ? tabSel[s.localId] : tabs[0];

  const addTab = () => {
    const n = `${s.localId}-${Date.now().toString(36)}`;
    termTabs.set(s.localId, [...tabs, n]);
    setTabSel({ ...tabSel, [s.localId]: n });
    setFocoTerm(true);
  };
  const closeTab = (id: string) => {
    if (id.endsWith("-run")) { rodando.get(s.localId)?.parar(); rodando.delete(s.localId); }
    closeTerminal(id);
    const rest = tabs.filter((t) => t !== id);
    if (rest.length === 0) { termTabs.delete(s.localId); setShowTerm("0"); }
    else termTabs.set(s.localId, rest);
    bump((x) => x + 1);
  };

  // A preparação abre a aba dela no terminal (specs/006), mesmo se pediu antes desta tela montar.
  useEffect(() => {
    const t = abrirAba.get(s.localId);
    if (t) { abrirAba.delete(s.localId); setShowTerm("1"); setTabSel((x) => ({ ...x, [s.localId]: t })); }
  }, [s.localId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ localId: string; tab: string }>).detail;
      if (d.localId !== s.localId) return;
      abrirAba.delete(s.localId);
      setFocoTerm(false);
      setShowTerm("1");
      setTabSel((t) => ({ ...t, [s.localId]: d.tab }));
      bump((x) => x + 1);
    };
    window.addEventListener("koda-term", f);
    return () => window.removeEventListener("koda-term", f);
  });

  // Worktree: raiz do repositório principal e a preparação dele (Rodar, Preparar agora).
  const [raiz, setRaiz] = useState<string | null>(null);
  const [cfg, setCfg] = useState<Preparacao | null>(null);
  const [prepAberta, setPrepAberta] = useState(false);
  useEffect(() => {
    let vivo = true;
    worktreeInfo(s.cwd).then((w) => {
      if (!vivo) return;
      setRaiz(w ? w.mainRoot : null);
      if (w) carregarPreparacao(w.mainRoot).then((c) => vivo && setCfg(c.prep)).catch(() => {});
    }).catch(() => {});
    return () => { vivo = false; };
  }, [s.cwd]);
  const run = rodando.get(s.localId);
  const rodar = () => {
    if (!cfg?.rodar) return;
    const tab = `${s.localId}-run`;
    if (!tabs.includes(tab)) termTabs.set(s.localId, [...tabs, tab]);
    abrirTerm();
    setTabSel({ ...tabSel, [s.localId]: tab });
    const info = { porta: 0, urls: [] as string[], parar: () => {} };
    const r = rodarServidor(tab, s.cwd, cfg.rodar, (u) => { info.urls = [...info.urls, u]; bump((x) => x + 1); });
    info.porta = r.porta;
    info.parar = r.parar;
    rodando.set(s.localId, info);
    bump((x) => x + 1);
  };
  const parar = () => {
    run?.parar();
    rodando.delete(s.localId);
    invoke("pty_write", { id: `${s.localId}-run`, data: "\x03" }).catch(() => {});
    bump((x) => x + 1);
  };
  const abrir = (url: string) => { abrirFora(url).catch(() => {}); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.ctrlKey && (e.key === "`" || e.key === "'" || e.code === "Backquote")) { e.preventDefault(); alternarTerm(); }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "g") { e.preventDefault(); alternarAlteracoes(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const dragTerm = (e: React.MouseEvent) => {
    e.preventDefault();
    const dock = e.currentTarget.parentElement!;
    const startY = e.clientY, startH = dock.offsetHeight;
    // No máximo metade da conversa (o CSS também limita, sem mudar a altura guardada).
    const move = (ev: MouseEvent) => setTermH(String(Math.max(Math.min(startH + startY - ev.clientY, dock.parentElement!.clientHeight / 2), 120)));
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const preparando = s.prep?.estado === "copiando" || s.prep?.estado === "rodando";
  const dicaRodar = s.prep?.estado === "rodando" ? "Espere a preparação terminar" : `Rodar ${cfg?.rodar} com uma porta só deste worktree`;
  const mais: Acao[] = !compacto ? [] : [
    ...(run?.urls[0] ? [{ nome: "Abrir no navegador", icone: ExternalLink, title: run.urls.join("\n"), agir: () => abrir(run.urls[0]) }] : []),
    ...(raiz && cfg?.rodar && !run ? [{ nome: "Rodar", icone: Play, title: dicaRodar, desativada: preparando, agir: rodar }] : []),
    ...(raiz ? [{ nome: "Preparação do projeto", icone: Wrench, agir: () => { esconderCima(); setPrepAberta(true); } }] : []),
    { nome: showTerm === "1" && !cima ? "Esconder o terminal" : "Terminal", icone: SquareTerminal, title: "Ctrl+'", agir: alternarTerm },
    { nome: "Nome e cor da sessão", icone: Pencil, agir: () => setEditarSessao(true) },
    ...(s.live ? [{ nome: "Encerrar e fechar", icone: Power, agir: onEncerrar }] : []),
  ];

  return (
    <>
      <header className="chat-head" data-tauri-drag-region>
        {cmp && <button className="btn sm cmp-voltar" title={`Voltar para a comparação: ${cmp.tarefa}`} aria-label="Voltar para a comparação" onClick={() => onVoltarCmp(cmp.id)}><Columns3 size={13} />{!compacto && " Comparação"}</button>}
        <KodaFace estado={kodaEstado(s)} size={28} title={KODA_LABEL[kodaEstado(s)]} />
        <div className="chat-title">
          <h1 onDoubleClick={() => setEditarSessao(true)} title="Duplo clique para renomear">
            {s.cor && <span className="cor-ponto" style={{ background: s.cor }} />}{s.title}
          </h1>
          <div className="chat-sub">
            <EngineBadge engine={s.engine} size={13} /> {adapterOf(s.engine).label} <span className="sep">·</span>
            {rotuloDaPasta(s.cwd) && <><span className="mach-tag"><Server size={11} /> {rotuloDaPasta(s.cwd)}</span></>}
            <FolderOpen size={12} /> <span className="corta" title={pastaParaExibir(s.cwd, home)}>{pastaParaExibir(s.cwd, home).replace(/^.*[\\/]([^\\/]+[\\/][^\\/]+)$/, "…/$1")}</span>
            {s.branch && <><GitBranch size={12} /> <span className="corta" title={s.branch}>{s.branch}</span></>}
          </div>
        </div>
        {!compacto && <button className="icon-btn" title="Nome e cor da sessão" onClick={() => setEditarSessao(true)}><Pencil size={14} /></button>}
        {editarSessao && <MenuSessao s={s} onSalvar={onMarca} onFechar={() => setEditarSessao(false)} />}
        <GastoChip s={s} onSend={onSend} />
        {s.live && <span className="live-pill" title="Processo do agente aberto">{!compacto && "ao vivo"}</span>}
        {!compacto && run?.urls[0] && <button className="btn sm run-url" title={run.urls.join("\n")} onClick={() => abrir(run.urls[0])}><ExternalLink size={13} /> Abrir no navegador</button>}
        {raiz && cfg?.rodar && (run
          ? <button className="btn sm run-on" title={`Parar ${cfg.rodar} (porta ${run.porta})`} onClick={parar}><Square size={12} /> Parar · {run.porta}</button>
          : !compacto && <button className="btn sm" disabled={preparando} title={dicaRodar} onClick={rodar}><Play size={12} /> Rodar</button>)}
        {!compacto && raiz && <button className="icon-btn" title="Preparação do projeto" onClick={() => setPrepAberta(true)}><Wrench size={15} /></button>}
        {!compacto && <button className={`icon-btn ${showTerm === "1" ? "on" : ""}`} title="Terminal (Ctrl+')" onClick={alternarTerm}><SquareTerminal size={16} /></button>}
        <button className={`icon-btn ${verAlteracoes ? "on" : ""}`} title="Alterações (Ctrl+Shift+G)" onClick={alternarAlteracoes}><GitCompareArrows size={16} /></button>
        {temNavegador && <button className={`icon-btn ${verNavegador ? "on" : ""}`} title={verNavegador ? "Esconder o navegador" : "Navegador"} onClick={() => ligarNavegador(!verNavegador)}><Globe size={16} /></button>}
        {!compacto && s.live && <button className="icon-btn" title="Encerrar e fechar a conversa (ela continua no projeto)" onClick={onEncerrar}><Power size={15} /></button>}
        {compacto && <MenuMais acoes={mais} />}
      </header>

      <div className="chat-body">
      <div className="chat-col" inert={cima}>
      <div
        className="messages" data-cwd={s.cwd} ref={scroller} onMouseUp={copiarSelecao}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (medida(el) !== tamanho.current) return; // rolagem causada pela mudança de tamanho, não pela pessoa
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          ancora.current = ancorar(el) ?? ancora.current;
        }}
      >
        <div className="messages-inner">
          {!s.loaded && <div className="loading">Carregando histórico…</div>}
          {s.loaded && s.items.length === 0 && (
            <div className="hint">Sessão nova com <b>{adapterOf(s.engine).label}</b> em <b>{projectName(s.cwd, home)}</b>. Mande a primeira mensagem.</div>
          )}
          {agrupar(items).map((b, n, blocos) => {
            if (b.tipo === "grupo")
              return <GrupoDeAcoes key={b.i} itens={b.itens} cwd={separar(s.cwd).path} rodando={s.status === "running" && n === blocos.length - 1 && !s.streaming} />;
            const it = b.item;
            return <MessageItem key={b.i} item={it} cwd={separar(s.cwd).path} onPermission={(c, r) => it.kind === "permission" && onAnswer(it.requestId, c, r)} />;
          })}
          {showThinking && s.thinkBuf && <div className="thinking live"><div className="thinking-body">{s.thinkBuf}</div></div>}
          {s.streaming && <div className="msg assistant streaming"><Markdown text={s.streaming} /></div>}
          {s.status === "running" && !s.streaming && !s.thinkBuf && (
            <div className="koda-working"><KodaFace estado="pensando" size={20} /> {adapterOf(s.engine).label} está pensando…</div>
          )}
          {s.fila?.map((m) => (
            <div key={m.id} className="msg user na-fila">
              <div className="bubble">
                <span className="fila-tag" title={m.entregue ? "O agente já recebeu e lê na próxima pausa, sem esperar terminar." : "Vai quando o agente terminar."}><Clock size={11} /> {m.agora ? "enviando agora" : m.entregue ? "entra na próxima pausa" : "na fila"}</span>
                {m.resumo ?? (m.mostrado || m.anexos.map((a) => a.nome).join(", "))}
              </div>
              {s.status !== "idle" && !m.agora && <button className="icon-btn sm" title="Enviar agora: interrompe o que o agente está fazendo (Ctrl+Enter)" onClick={() => onAgora(m.id)}><Zap size={12} /></button>}
              <button className="icon-btn sm" title="Tirar da fila" onClick={() => onTirarDaFila(m.id)}><X size={12} /></button>
            </div>
          ))}
          {!!s.fila?.length && s.status === "idle" && <button className="btn sm fila-agora" onClick={onFila}>Enviar a fila agora</button>}
        </div>
      </div>
      {copiado > 0 && <div className="copiado">Copiado</div>}

      {s.prep && <PrepBanner s={s} onVer={() => { abrirTerm(); setTabSel({ ...tabSel, [s.localId]: `${s.localId}-prep` }); }}
        onCancelar={onCancelarPrep}
        onTentar={() => raiz && cfg && onPreparar(raiz, cfg)} onSeguir={onSeguir} onFechar={onFecharPrep} />}
      {!s.prep && raiz && cfg && s.items.length === 0 && (cfg.preparar || cfg.copiar.length > 0) && (
        <div className="prep-banner">
          <Wrench size={14} /> <span>Este worktree ainda não foi preparado pelo Koda.</span>
          <span className="grow" />
          <button className="btn sm" onClick={() => onPreparar(raiz, cfg)}>Preparar agora</button>
        </div>
      )}
      {prepAberta && raiz && <PrepDialog raiz={raiz} nome={projectName(raiz, home)} onClose={() => setPrepAberta(false)} onSalvo={setCfg} />}

      <AvisoRetorno s={s} onLimpar={onTarefaNova} />
      <Composer s={s} onSend={onEnviar} onAgora={() => onAgora()} onPuxar={() => { const m = editavel(s.fila); if (m) onTirarDaFila(m.id); return m?.mostrado; }} onInterrupt={onInterrupt} onOption={onOption} />

      {showTerm === "1" && (
        <div className="term-dock" style={{ height: +termH }}>
          <div className="dock-resize" onMouseDown={dragTerm} />
          <div className="term-tabs">
            {tabs.map((t, i) => (
              <div key={t} className={`term-tab ${t === activeTab ? "sel" : ""}`} onClick={() => { setFocoTerm(true); setTabSel({ ...tabSel, [s.localId]: t }); }}>
                {t.endsWith("-prep") ? <><Wrench size={12} /> Preparação</> : t.endsWith("-run") ? <><Play size={12} /> Rodar</> : <><SquareTerminal size={12} /> Terminal {tabs.filter((x) => !/-(prep|run)$/.test(x)).indexOf(t) + 1 || i + 1}</>}
                <button className="term-x" title="Fechar terminal" onClick={(e) => { e.stopPropagation(); closeTab(t); }}><X size={11} /></button>
              </div>
            ))}
            <button className="icon-btn sm" title="Novo terminal" onClick={addTab}><Plus size={13} /></button>
            <span className="grow" />
            <span className="term-cwd"><bdi dir="ltr">{rotuloDaPasta(s.cwd) ? `${rotuloDaPasta(s.cwd)}: ` : ""}{pastaParaExibir(s.cwd, home)}</bdi></span>
            <button className="icon-btn sm" title="Esconder" onClick={() => setShowTerm("0")}><X size={13} /></button>
          </div>
          <TerminalPane key={activeTab} id={activeTab} cwd={s.cwd} focus={focoTerm} />
        </div>
      )}
      </div>
      {verNavegador && <PainelNavegador pasta={s.cwd} modo={alteracoes} inicial={run?.urls[0]} onClose={() => { ligarNavegador(false); setTimeout(focarCaixa); }} />}
      {(verAlteracoes || (alteracoes === "cima" && jaPorCima)) && (
        <ChangesPanel
          modo={!verAlteracoes ? "guardado" : alteracoes}
          onVerPedido={cima && s.status === "waiting" ? () => {
            esconderCima();
            setTimeout(() => scroller.current?.querySelector("[data-atalho]")?.scrollIntoView({ block: "center" }));
          } : undefined}
          cwd={s.cwd} title={s.title} issue={s.issue} refreshKey={`${s.status}-${s.items.length}`} busy={s.status === "running"}
          onSendReview={(t) => { esconderCima(); onSend(t); }} onClose={alternarAlteracoes}
          onWorktreeRemoved={(msg) => {
            if (s.live) onStop();
            for (const t of termTabs.get(s.localId) ?? []) closeTerminal(t);
            termTabs.delete(s.localId);
            setShowTerm("0");
            setShowChanges("0");
            setPorCima(false);
            setJaPorCima(false);
            onNotice(msg, "info");
          }}
        />
      )}
      </div>
    </>
  );
}
