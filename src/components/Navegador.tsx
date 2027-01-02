import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Globe, Hand, Loader2, Monitor, RotateCw, Trash2, X } from "lucide-react";
import { abrirFora } from "../abrir";
import {
  abasDe, apagarLogins, controlar, fechar, guardarEndereco, ir, ligarAgentes, ligarNavegadorIntegrado, mostrar, travar, ultimoEndereco, useAgentesLigados, useNavegadorLigado, useUsoDoNavegador, type Aba,
} from "../navegador";
import { enderecoCurto, enderecoDe, erroDoNavegador, lugarDe, mesmoLugar, pontosDe, type Lugar } from "../navegador-logic";

/** Avisos pequenos e passageiros do Koda: ficam atrás da página, em vez de fazê-la sumir. */
const DEIXA_PASSAR = ".cel-chip, .copiado";

/** Página ao lado da conversa (specs/032). O navegador é do projeto: as conversas dele usam o mesmo. */
export function PainelNavegador({ pasta, modo, inicial, onClose }: {
  pasta: string;
  modo: "lado" | "cima";
  /** Servidor que o Koda está rodando neste projeto, para a primeira vez. */
  inicial?: string;
  onClose: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLInputElement>(null);
  const [situacao, setSituacao] = useState<"aberto" | "outra" | "falhou">("aberto");
  const [vez, setVez] = useState(0);
  const [abas, setAbas] = useState<Aba[]>([]);
  const [texto, setTexto] = useState("");
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; ruim: boolean } | null>(null);
  const [computador, setComputador] = useState(() => localStorage.getItem("koda.navegador.computador") === "1");
  const comoComputador = useRef(computador);
  comoComputador.current = computador;
  const [limpar, setLimpar] = useState(false);
  const atual = abas.find((a) => a.ativa);
  const url = atual?.url ?? "", vazia = !url || url === "about:blank";
  const erro = (e: unknown) => setAviso({ texto: erroDoNavegador(e), ruim: true });
  // O agente está usando: a página é dele até a pessoa assumir (specs/031).
  const { uso, controle } = useUsoDoNavegador();
  const agente = uso[pasta], meu = !!agente && !!controle[pasta], travado = !!agente && !meu;
  const trocar = (pessoa: boolean) => controlar(pasta, pessoa).then(() => { if (pessoa) return ir(pasta, "focar"); }).catch(erro);
  const pedir = (acao: string, valor?: string) => { setAviso(null); ir(pasta, acao, valor).catch(erro); };

  useEffect(() => { travar(pasta, travado); }, [pasta, travado]);
  useEffect(() => () => { travar(pasta, false); }, [pasta]);

  const abaVazia = useRef(vazia);
  abaVazia.current = vazia;
  useEffect(() => {
    setSituacao("aberto");
    const receber = (l: Aba[]) => {
      setAbas((antes) => (JSON.stringify(antes) === JSON.stringify(l) ? antes : l));
      const u = l.find((a) => a.ativa)?.url ?? "";
      if (/^https?:/.test(u) && u !== ultimoEndereco(pasta)) guardarEndereco(pasta, u);
    };
    const un = [
      listen<{ pasta: string; abas: Aba[] }>("navegador-abas", ({ payload: p }) => { if (p.pasta === pasta) receber(p.abas); }),
      listen<{ pasta: string; nome: string | null; ok: boolean }>("navegador-baixou", ({ payload: p }) => {
        if (p.pasta === pasta) setAviso({ texto: p.ok ? `Baixado na pasta de downloads${p.nome ? `: ${p.nome}` : "."}` : "O download falhou.", ruim: !p.ok });
      }),
    ];
    // Muita página troca o endereço sem carregar de novo, e isso não avisa.
    const conferir = window.setInterval(() => { abasDe(pasta).then(receber).catch(() => {}); }, 1000);

    // A página é uma janela do sistema por cima do painel: acompanha o lugar dele e some quando
    // um menu ou aviso do Koda abre em cima.
    const agora = (): Lugar | null => {
      const el = area.current;
      const l = el && lugarDe(el.getBoundingClientRect(), comoComputador.current);
      if (!l || abaVazia.current) return null;
      const coberta = pontosDe(l).some(({ x, y }) => {
        const t = document.elementFromPoint(x, y);
        return !!t && !el.contains(t) && !t.closest(DEIXA_PASSAR);
      });
      return coberta ? null : l;
    };
    const comeco = lugarDe(area.current!.getBoundingClientRect(), comoComputador.current) ?? { x: 0, y: 0, largura: 800, altura: 600, zoom: 1 };
    const pagina = mostrar(pasta, comeco, ultimoEndereco(pasta) ?? inicial, () => setSituacao("outra"), (e) => { setSituacao("falhou"); erro(e); });
    let ultimo: Lugar | null = comeco;
    const acompanhar = () => {
      const l = agora();
      if (mesmoLugar(l, ultimo)) return;
      ultimo = l;
      pagina.mover(l);
    };
    const ro = new ResizeObserver(acompanhar);
    ro.observe(area.current!);
    const relogio = window.setInterval(acompanhar, 100);
    return () => {
      ro.disconnect();
      clearInterval(relogio);
      clearInterval(conferir);
      pagina.soltar();
      un.forEach((p) => p.then((f) => f()));
    };
  }, [pasta, vez]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!editando) setTexto(enderecoCurto(url)); }, [url, editando]);

  const navegar = () => {
    const u = enderecoDe(texto);
    if (!u) return;
    barra.current?.blur();
    setAviso(null);
    ir(pasta, "abrir", u).then(() => ir(pasta, "focar")).catch(erro);
  };
  const fecharTudo = () => { if (meu) trocar(false); fechar(pasta).catch(() => {}); onClose(); };

  return (
    <aside className={`changes nav ${modo}`} aria-label="Navegador">
      <div className="nav-head">
        <button className="icon-btn" title="Voltar (Alt+←)" aria-label="Voltar" disabled={travado} onClick={() => pedir("voltar")}><ArrowLeft size={15} /></button>
        <button className="icon-btn" title="Avançar (Alt+→)" aria-label="Avançar" disabled={travado} onClick={() => pedir("avancar")}><ArrowRight size={15} /></button>
        <button className="icon-btn" title="Recarregar (Ctrl+R)" aria-label="Recarregar" disabled={travado} onClick={() => pedir("recarregar")}>{atual?.carregando ? <Loader2 size={14} className="spin" /> : <RotateCw size={14} />}</button>
        <input
          ref={barra} className="nav-endereco" disabled={travado} value={texto} spellCheck={false} placeholder="Endereço ou busca" aria-label="Endereço"
          onChange={(e) => setTexto(e.target.value)} onFocus={(e) => { setEditando(true); const el = e.currentTarget; setTimeout(() => el.select()); }}
          onBlur={() => setEditando(false)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); navegar(); } }}
        />
        <button className={`icon-btn ${computador ? "on" : ""}`} title="Ver na largura de um computador" aria-label="Ver na largura de um computador" aria-pressed={computador}
          onClick={() => { localStorage.setItem("koda.navegador.computador", computador ? "0" : "1"); setComputador(!computador); }}><Monitor size={14} /></button>
        <button className="icon-btn" title="Abrir no seu navegador" aria-label="Abrir no seu navegador" disabled={!/^https?:/.test(url)} onClick={() => { abrirFora(url).catch(erro); }}><ExternalLink size={14} /></button>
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
            apagarLogins(pasta).then(() => setVez((n) => n + 1)).catch(erro);
          }}>Apagar</button>
        </div>
      )}
      {abas.length > 1 && (
        <div className="term-tabs">
          {abas.map((a) => (
            <div key={a.id} className={`term-tab ${a.ativa ? "sel" : ""}`} title={a.url} onClick={() => !a.ativa && pedir("aba", a.id)}>
              <span className="nav-aba">{a.titulo || enderecoCurto(a.url) || "Nova aba"}</span>
              <button className="term-x" title="Fechar aba" aria-label="Fechar aba" onClick={(e) => { e.stopPropagation(); pedir("fechar-aba", a.id); }}><X size={11} /></button>
            </div>
          ))}
        </div>
      )}
      {aviso && <div className={`nav-aviso ${aviso.ruim ? "ruim" : ""}`} role={aviso.ruim ? "alert" : "status"}>{aviso.ruim ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />} <span>{aviso.texto}</span><button className="icon-btn sm" title="Fechar aviso" onClick={() => setAviso(null)}><X size={12} /></button></div>}
      <div ref={area} className="nav-area">
        {situacao !== "aberto" ? (
          <div className="nav-vazio"><span>{situacao === "outra" ? "O navegador deste projeto está à vista em outra conversa." : "O navegador está fechado."}</span><button className="btn sm" onClick={() => setVez((n) => n + 1)}>{situacao === "outra" ? "Mostrar aqui" : "Abrir de novo"}</button></div>
        ) : vazia && (atual?.carregando || !atual ? <div className="nav-vazio"><Loader2 size={16} className="spin" /> Abrindo…</div> : <div className="nav-vazio"><Globe size={16} /> Digite um endereço acima</div>)}
      </div>
    </aside>
  );
}

/** Extensões › Navegador. Já vem com o Koda: aqui só se liga e desliga. */
export function AbaNavegador() {
  const ligado = useNavegadorLigado(), agentes = useAgentesLigados();
  return (
    <div className="nav-cartao">
      <div className="ext-card-head">
        <div className="ext-icon"><Globe size={16} /></div>
        <div className="ext-main">
          <div className="ext-name">Navegador integrado</div>
          <div className="ext-meta"><span className="muted">Já vem com o Koda, sem download</span></div>
        </div>
      </div>
      <p>Mostra sites e o que você está desenvolvendo ao lado da conversa. Abra pelo globo no topo da conversa.</p>
      <ul>
        <li>Cada projeto tem o próprio navegador. Os logins ficam salvos neste computador, separados do seu navegador de sempre.</li>
        <li>Gasta memória só enquanto está aberto.</li>
      </ul>
      <label className="nav-opcao">
        <input type="checkbox" checked={ligado} onChange={(e) => ligarNavegadorIntegrado(e.target.checked)} />
        <span>Usar o navegador integrado<small>Desligado, o globo some das conversas e os agentes não têm navegador.</small></span>
      </label>
      {ligado && (
        <label className="nav-opcao">
          <input type="checkbox" checked={agentes} onChange={(e) => ligarAgentes(e.target.checked)} />
          <span>Os agentes podem usar<small>Claude, Codex e OpenCode. Cada site novo pede a sua permissão; só o que roda neste computador já começa liberado. Vale a partir da próxima vez que o agente iniciar.</small></span>
        </label>
      )}
    </div>
  );
}
