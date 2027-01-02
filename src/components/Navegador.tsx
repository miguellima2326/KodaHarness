import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Download, ExternalLink, Globe, Hand, Loader2, Monitor, RotateCw, Trash2, X } from "lucide-react";
import { abrirFora } from "../abrir";
import {
  agentesLigados, apagarLogins, atualizarInfo, baixarNavegador, cancelarDownload, colar, controlar, copiar, enviar, fechar, guardarEndereco, ir, ligarAgentes, mostrar, removerNavegador, ultimoEndereco, useNavegador, useUsoDoNavegador,
} from "../navegador";
import { abaNova, enderecoCurto, enderecoDe, erroDoNavegador, medidas, mega, modificadores, partesDoTexto, pontoNaPagina, tecla, type Area } from "../navegador-logic";

type Aba = { tabId: string; title: string; url: string; active: boolean };
const BOTOES = ["left", "middle", "right", "back", "forward"];

/** Página ao lado da conversa (specs/030). O navegador é do projeto: as conversas dele usam o mesmo. */
export function PainelNavegador({ pasta, modo, inicial, onClose }: {
  pasta: string;
  modo: "lado" | "cima";
  /** Servidor que o Koda está rodando neste projeto, para a primeira vez. */
  inicial?: string;
  onClose: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const barra = useRef<HTMLInputElement>(null);
  const pagina = useRef<Area>({ largura: 800, altura: 600 });
  const [estado, setEstado] = useState<"abrindo" | "aberto" | "fechou">("abrindo");
  const [vez, setVez] = useState(0);
  const [abas, setAbas] = useState<Aba[]>([]);
  const [texto, setTexto] = useState("");
  const [editando, setEditando] = useState(false);
  const [carregando, setCarregando] = useState(0);
  const [erro, setErro] = useState("");
  const [computador, setComputador] = useState(() => localStorage.getItem("koda.navegador.computador") === "1");
  const [limpar, setLimpar] = useState(false);
  const atual = abas.find((a) => a.active);
  const url = atual?.url ?? "";
  // O agente está usando: a página é dele até a pessoa assumir (specs/031).
  const { uso, controle } = useUsoDoNavegador();
  const agente = uso[pasta], meu = !!agente && !!controle[pasta], travado = !!agente && !meu;
  const trocar = (pessoa: boolean) => controlar(pasta, pessoa).then(() => { if (pessoa) campo.current?.focus(); }).catch((e) => setErro(String(e)));

  const tamanho = () => medidas({ largura: area.current!.clientWidth, altura: area.current!.clientHeight }, computador);
  const pedir = async (acao: string, mais?: Parameters<typeof ir>[2]) => {
    setErro("");
    setCarregando((n) => n + 1);
    try { await ir(pasta, acao, mais); } catch (e) { setErro(erroDoNavegador(e)); }
    setCarregando((n) => n - 1);
  };

  useEffect(() => {
    let primeira = true, ids: string[] = [];
    setEstado("abrindo");
    setErro("");
    return mostrar(pasta, tamanho(), (m) => {
      if (m.type === "frame") {
        pagina.current = { largura: m.metadata.deviceWidth, altura: m.metadata.deviceHeight };
        const el = img.current!;
        // Só pede a próxima depois de desenhar esta.
        el.onload = el.onerror = () => enviar(pasta, { type: "ack", seq: m.seq });
        el.src = `data:image/jpeg;base64,${m.data}`;
      } else if (m.type === "tabs") {
        setAbas(m.tabs);
        const nova = abaNova(ids, m.tabs);
        ids = m.tabs.map((a: Aba) => a.tabId);
        if (nova) pedir("aba", { valor: nova });
        const u: string = m.tabs.find((a: Aba) => a.active)?.url ?? "";
        if (/^https?:/.test(u)) guardarEndereco(pasta, u);
        else if (primeira && u === "about:blank") {
          const ir1 = ultimoEndereco(pasta) ?? inicial;
          if (ir1) pedir("abrir", { valor: ir1 });
        }
        primeira = false;
      } else if (m.type === "url") {
        setAbas((l) => l.map((a) => (a.active ? { ...a, url: m.url } : a)));
        if (/^https?:/.test(m.url)) guardarEndereco(pasta, m.url);
      } else if (m.type === "fim") setEstado("fechou");
    }, () => { setEstado("aberto"); campo.current?.focus(); }, (e) => { setEstado("fechou"); setErro(erroDoNavegador(e)); });
  }, [pasta, vez]); // eslint-disable-line react-hooks/exhaustive-deps

  // A página acompanha o tamanho do painel.
  useEffect(() => {
    if (estado !== "aberto") return;
    let t = 0, antes = JSON.stringify(tamanho());
    const ajustar = () => {
      const m = tamanho();
      if (m.largura < 50 || JSON.stringify(m) === antes) return;
      antes = JSON.stringify(m);
      ir(pasta, "tamanho", m).catch(() => {});
    };
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(ajustar, 150); });
    ro.observe(area.current!);
    ir(pasta, "tamanho", tamanho()).catch(() => {});
    return () => { clearTimeout(t); ro.disconnect(); };
  }, [estado, computador]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!editando) setTexto(enderecoCurto(url)); }, [url, editando]);

  /** Depois de um clique ou Enter: link que abre em outra aba. */
  const conferir = useRef(0);
  const conferirAbas = () => {
    clearTimeout(conferir.current);
    conferir.current = window.setTimeout(() => { ir(pasta, "abas").catch(() => {}); }, 350);
  };
  useEffect(() => () => clearTimeout(conferir.current), []);

  /* ---------- mouse ---------- */
  const apertado = useRef("none");
  const ponto = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect();
    return pontoNaPagina(e.clientX - r.left, e.clientY - r.top, { largura: r.width, altura: r.height }, pagina.current);
  };
  const mouse = (eventType: string, e: React.MouseEvent, mais: object = {}) => {
    const p = ponto(e);
    if (p) enviar(pasta, { type: "input_mouse", eventType, ...p, button: apertado.current, clickCount: 0, modifiers: modificadores(e), ...mais });
  };
  // Um movimento por quadro basta.
  const mover = useRef<React.MouseEvent | null>(null);
  const aoMover = (e: React.MouseEvent) => {
    if (!mover.current) requestAnimationFrame(() => { const u = mover.current; mover.current = null; if (u && area.current) mouse("mouseMoved", u); });
    mover.current = e;
  };
  const aoApertar = (e: React.PointerEvent) => {
    e.preventDefault();
    campo.current?.focus();
    // Arrastar para fora do painel continua valendo até soltar.
    e.currentTarget.setPointerCapture(e.pointerId);
    apertado.current = BOTOES[e.button] ?? "left";
    mover.current = null;
    mouse("mousePressed", e, { clickCount: cliques(e) });
  };
  const ultimo = useRef({ t: 0, x: 0, y: 0, n: 0 });
  const cliques = (e: React.MouseEvent) => {
    const u = ultimo.current, perto = Math.abs(u.x - e.clientX) < 5 && Math.abs(u.y - e.clientY) < 5;
    ultimo.current = { t: e.timeStamp, x: e.clientX, y: e.clientY, n: perto && e.timeStamp - u.t < 400 ? Math.min(u.n + 1, 3) : 1 };
    return ultimo.current.n;
  };
  const aoSoltar = (e: React.PointerEvent) => {
    if (apertado.current === "none") return;
    mover.current = null;
    mouse("mouseReleased", e, { clickCount: ultimo.current.n });
    apertado.current = "none";
    conferirAbas();
  };
  const aoRolar = (e: React.WheelEvent) => {
    const f = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? pagina.current.altura : 1;
    mouse("mouseWheel", e, { deltaX: e.deltaX * f, deltaY: e.deltaY * f });
  };

  /* ---------- teclado ---------- */
  const aoTeclar = (e: React.KeyboardEvent) => {
    if (travado) return;
    const a = tecla({
      key: e.key, code: e.code, keyCode: e.keyCode, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey,
      isComposing: e.nativeEvent.isComposing, altGr: e.getModifierState("AltGraph"),
    });
    if (a.tipo === "koda") return;
    e.stopPropagation();
    if (a.tipo === "campo") return;
    e.preventDefault();
    if (a.tipo === "tecla") { a.msgs.forEach((m) => enviar(pasta, m)); if (e.key === "Enter") conferirAbas(); }
    else if (a.tipo === "endereco") barra.current?.select();
    else if (a.tipo === "ir") pedir(a.acao);
    else copiar(pasta).then(async (t) => {
      if (!t) return;
      await navigator.clipboard.writeText(t);
      if (a.recortar) for (const eventType of ["keyDown", "keyUp"]) enviar(pasta, { type: "input_keyboard", eventType, key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 });
    }).catch((x) => setErro(erroDoNavegador(x)));
  };
  const escrever = async (t: string) => {
    const { tipo, partes } = partesDoTexto(t);
    try {
      for (const p of partes) {
        if (tipo === "letra") enviar(pasta, { type: "input_keyboard", eventType: "char", text: p });
        else await colar(pasta, p);
      }
    } catch (e) { setErro(erroDoNavegador(e)); }
  };
  /** Texto que o teclado montou (acento, emoji): vai inteiro e o campo volta a ficar vazio. */
  const esvaziar = () => { const c = campo.current!; escrever(c.value); c.value = ""; };

  const navegar = () => {
    const u = enderecoDe(texto);
    if (!u) return;
    barra.current?.blur();
    campo.current?.focus();
    pedir("abrir", { valor: u });
  };
  const fecharTudo = () => { if (meu) trocar(false); fechar(pasta).catch(() => {}); onClose(); };

  return (
    <aside className={`changes nav ${modo}`} aria-label="Navegador">
      <div className="nav-head">
        <button className="icon-btn" title="Voltar (Alt+←)" aria-label="Voltar" disabled={travado} onClick={() => pedir("voltar")}><ArrowLeft size={15} /></button>
        <button className="icon-btn" title="Avançar (Alt+→)" aria-label="Avançar" disabled={travado} onClick={() => pedir("avancar")}><ArrowRight size={15} /></button>
        <button className="icon-btn" title="Recarregar (Ctrl+R)" aria-label="Recarregar" disabled={travado} onClick={() => pedir("recarregar")}>{carregando > 0 ? <Loader2 size={14} className="spin" /> : <RotateCw size={14} />}</button>
        <input
          ref={barra} className="nav-endereco" disabled={travado} value={texto} spellCheck={false} placeholder="Endereço ou busca" aria-label="Endereço"
          onChange={(e) => setTexto(e.target.value)} onFocus={(e) => { setEditando(true); const el = e.currentTarget; setTimeout(() => el.select()); }}
          onBlur={() => setEditando(false)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); navegar(); } }}
        />
        <button className={`icon-btn ${computador ? "on" : ""}`} title="Ver na largura de um computador" aria-label="Ver na largura de um computador" aria-pressed={computador}
          onClick={() => { localStorage.setItem("koda.navegador.computador", computador ? "0" : "1"); setComputador(!computador); }}><Monitor size={14} /></button>
        <button className="icon-btn" title="Abrir no seu navegador" aria-label="Abrir no seu navegador" disabled={!/^https?:/.test(url)} onClick={() => { abrirFora(url).catch((e) => setErro(String(e))); }}><ExternalLink size={14} /></button>
        <button className="icon-btn" title="Apagar os logins deste projeto" aria-label="Apagar os logins deste projeto" onClick={() => setLimpar(!limpar)}><Trash2 size={14} /></button>
        <button className="icon-btn" title="Fechar o navegador (os logins ficam salvos)" aria-label="Fechar o navegador" onClick={fecharTudo}><X size={15} /></button>
      </div>
      {agente && (
        <div className={`nav-agente ${meu ? "meu" : ""}`} role="status">
          {meu ? <Hand size={13} /> : <Loader2 size={13} className="spin" />}
          <span>{meu ? `Você está no controle. ${agente.quem} espera.` : `${agente.quem} está ${agente.acao}`}</span>
          <button className={`btn sm ${meu ? "primary" : ""}`} onClick={() => trocar(!meu)}>{meu ? "Devolver" : "Assumir controle"}</button>
        </div>
      )}
      {limpar && (
        <div className="nav-aviso">
          <span>Apagar os logins e os sites permitidos deste projeto?</span>
          <button className="btn sm" onClick={() => setLimpar(false)}>Cancelar</button>
          <button className="btn sm danger" onClick={() => {
            setLimpar(false);
            setAbas([]);
            guardarEndereco(pasta, null);
            apagarLogins(pasta).then(() => { atualizarInfo(); setVez((n) => n + 1); }).catch((e) => setErro(erroDoNavegador(e)));
          }}>Apagar</button>
        </div>
      )}
      {abas.length > 1 && (
        <div className="term-tabs">
          {abas.map((a) => (
            <div key={a.tabId} className={`term-tab ${a.active ? "sel" : ""}`} title={a.url} onClick={() => !a.active && pedir("aba", { valor: a.tabId })}>
              <span className="nav-aba">{a.title || enderecoCurto(a.url) || "Nova aba"}</span>
              <button className="term-x" title="Fechar aba" aria-label="Fechar aba" onClick={(e) => { e.stopPropagation(); pedir("fechar-aba", { valor: a.tabId }); }}><X size={11} /></button>
            </div>
          ))}
        </div>
      )}
      {erro && <div className="nav-aviso ruim" role="alert"><AlertTriangle size={13} /> <span>{erro}</span><button className="icon-btn sm" title="Fechar aviso" onClick={() => setErro("")}><X size={12} /></button></div>}
      <div ref={area} className="nav-area"
        onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} onWheel={aoRolar} onContextMenu={(e) => e.preventDefault()}>
        <img ref={img} alt="" draggable={false} style={estado === "aberto" && url !== "about:blank" ? undefined : { visibility: "hidden" }} />
        <textarea ref={campo} className="nav-campo" aria-label="Página do navegador" autoComplete="off" autoCapitalize="off" spellCheck={false}
          onKeyDown={aoTeclar}
          onInput={(e) => { if (!(e.nativeEvent as InputEvent).isComposing) esvaziar(); }} onCompositionEnd={esvaziar}
          onPaste={(e) => { e.preventDefault(); escrever(e.clipboardData.getData("text/plain")); }} />
        {travado && <div className="nav-trava" title="Use Assumir controle para mexer na página" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onWheel={(e) => e.stopPropagation()} />}
        {estado === "abrindo" && <div className="nav-vazio"><Loader2 size={16} className="spin" /> Abrindo o navegador…</div>}
        {estado === "aberto" && url === "about:blank" && !carregando && <div className="nav-vazio"><Globe size={16} /> Digite um endereço acima</div>}
        {estado === "fechou" && <div className="nav-vazio"><span>O navegador está fechado.</span><button className="btn sm" onPointerDown={(e) => e.stopPropagation()} onClick={() => setVez((n) => n + 1)}>Abrir de novo</button></div>}
      </div>
    </aside>
  );
}

const ETAPA = { motor: "Baixando o motor", chrome: "Baixando o Chrome", abrindo: "Instalando" };

/** Extensões › Navegador: baixar ou remover. */
export function AbaNavegador() {
  const { info, progresso: p, baixando, erro } = useNavegador();
  const [remover, setRemover] = useState(false);
  useEffect(() => { atualizarInfo(); }, []);
  const pct = p?.total ? Math.floor((p.baixado / p.total) * 100) : null;
  return (
    <div className="nav-cartao">
      <div className="ext-card-head">
        <div className="ext-icon"><Globe size={16} /></div>
        <div className="ext-main">
          <div className="ext-name">Navegador integrado</div>
          <div className="ext-meta">
            {info?.pronto ? <span className="installed"><CheckCircle2 size={13} /> Instalado</span> : <span className="muted">Opcional</span>}
            {!!info?.tamanho && <span className="muted">{mega(info.tamanho)} em disco</span>}
            {info?.chromeVersao && <span className="muted">Chrome {info.chromeVersao}</span>}
          </div>
        </div>
      </div>
      <p>Mostra sites e o que você está desenvolvendo ao lado da conversa. Abra pelo globo no topo da conversa.</p>
      <ul>
        <li>{info?.chromeDoSistema ? "Usa o Chrome que você já tem: baixa só o motor, 26 MB." : "Baixa cerca de 160 MB e ocupa uns 320 MB."}</li>
        <li>Cada projeto tem o próprio navegador. Os logins ficam salvos neste computador, separados do seu navegador de sempre.</li>
        <li>Gasta memória só enquanto está aberto.</li>
      </ul>
      {info?.pronto && (
        <label className="nav-opcao">
          <input type="checkbox" checked={agentesLigados()} onChange={(e) => ligarAgentes(e.target.checked)} />
          <span>Os agentes podem usar<small>Claude, Codex e OpenCode. Cada site novo pede a sua permissão; só o que roda neste computador já começa liberado. Vale a partir da próxima vez que o agente iniciar.</small></span>
        </label>
      )}
      {erro && <div className="nav-aviso ruim" role="alert"><AlertTriangle size={13} /> <span>{erro}</span></div>}
      {info && !info.suportado && <p className="muted">Ainda não há versão para este sistema.</p>}
      {baixando && <div className="nav-baixando" role="status">
        <div className="atu-barra"><span style={{ width: `${p?.etapa === "abrindo" ? 100 : pct ?? 0}%` }} /></div>
        <span className="muted">{p ? ETAPA[p.etapa] : "Começando"}{pct != null ? ` · ${pct}%` : "…"}</span>
      </div>}
      <div className="nav-acoes">
        {baixando ? <button className="btn" onClick={() => cancelarDownload()}>Cancelar</button>
          : remover ? <>
            <span className="grow">Remover o navegador?</span>
            <button className="btn" onClick={() => setRemover(false)}>Cancelar</button>
            {!!info?.perfis && <button className="btn danger" onClick={() => { setRemover(false); removerNavegador(true); }}>Remover e apagar logins</button>}
            <button className="btn danger" onClick={() => { setRemover(false); removerNavegador(false); }}>Remover{info?.perfis ? " e manter logins" : ""}</button>
          </> : info?.pronto ? <>
            <button className="btn" title="Baixa de novo a versão mais recente" onClick={baixarNavegador}><RotateCw size={13} /> Atualizar</button>
            <button className="btn danger" onClick={() => setRemover(true)}><Trash2 size={13} /> Remover</button>
          </> : info?.suportado && <button className="btn primary" onClick={baixarNavegador}><Download size={13} /> Baixar</button>}
      </div>
    </div>
  );
}
