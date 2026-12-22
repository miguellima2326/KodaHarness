import { useCallback, useEffect, useRef, useState } from "react";
import { X, RefreshCw, Download, LogIn, CheckCircle2, CircleDashed, AlertCircle, ExternalLink, Laptop, Server, Loader2, TerminalSquare } from "lucide-react";
import { useSettings, updateEngine } from "../settings";
import { adapterOf } from "../engines";
import { AGENTES, RECEITAS, comandoEntrar, comandoInstalar, type Agente, type Estado } from "../agents-logic";
import { ehWindows, pastaDoTerminal, verificarAgentes, type Onde, type Verificado } from "../agents";
import { abrirNoNavegador } from "../github";
import { EngineBadge } from "./EngineBadge";
import { KodaFace } from "./KodaFace";
import { Select } from "./Select";
import { TerminalPane, closeTerminal } from "./Terminal";

const ROTULO: Record<Estado, string> = {
  "nao-instalado": "Não instalado",
  "falta-adaptador": "Falta o adaptador",
  "falta-entrar": "Falta entrar",
  pronto: "Pronto",
};

type Acao = { agente: Agente; tipo: "instalar" | "entrar"; comando: string; id: string; pasta: string };

/** Tela "Agentes prontos?" (specs/003, História 1): situação, Instalar e Entrar no terminal embutido. */
export function AgentsSetup({ home, onClose }: { home: string; onClose: () => void }) {
  const settings = useSettings();
  const maquinas = settings.machines ?? [];
  const [onde, setOnde] = useState<Onde>("local");
  const [sit, setSit] = useState<Record<Agente, Verificado> | null>(null);
  const [erro, setErro] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [acao, setAcao] = useState<Acao | null>(null);
  const antes = useRef<Record<string, Estado>>({});
  const seq = useRef(0);

  const verificar = useCallback(async () => {
    setVerificando(true);
    try {
      const r = await verificarAgentes(onde, home);
      setErro("");
      // Ficou pronto agora: liga o agente nas Configurações (FR-006).
      for (const a of AGENTES) {
        if (r[a].estado === "pronto" && antes.current[a] && antes.current[a] !== "pronto") updateEngine(a, { enabled: true });
        antes.current[a] = r[a].estado;
      }
      setSit(r);
    } catch (e) {
      setErro(String(e).replace(/^Error: /, ""));
    } finally {
      setVerificando(false);
    }
  }, [onde, home]);

  useEffect(() => { setSit(null); antes.current = {}; verificar(); }, [onde]); // eslint-disable-line react-hooks/exhaustive-deps

  // Com o terminal aberto, verifica de novo a cada 4 s (o instalador/login pode terminar a qualquer momento).
  useEffect(() => {
    if (!acao) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") verificar(); }, 4000);
    return () => clearInterval(t);
  }, [acao, verificar]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !acao && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, acao]);

  const fecharTerminal = () => {
    if (acao) closeTerminal(acao.id);
    setAcao(null);
    verificar();
  };

  const rodar = async (agente: Agente, tipo: Acao["tipo"]) => {
    if (acao) closeTerminal(acao.id);
    const s = sit?.[agente].sondagem;
    const comando = tipo === "instalar" ? comandoInstalar(agente, ehWindows(onde), s) : comandoEntrar(agente, s);
    setAcao({ agente, tipo, comando, id: `setup-${++seq.current}`, pasta: await pastaDoTerminal(onde, home) });
  };

  const prontos = sit ? AGENTES.filter((a) => sit[a].estado === "pronto").length : 0;

  return (
    <div className="page setup">
      <div className="page-body">
        <button className="icon-btn page-close" title="Fechar (Esc)" onClick={onClose}><X size={17} /></button>
        <div className="page-inner setup-inner">
          <div className="setup-head">
            <KodaFace estado={!sit ? "pensando" : prontos ? "pronto" : "parado"} size={44} />
            <div>
              <h2>Agentes prontos?</h2>
              <p className="muted">
                O Koda usa os programas oficiais de cada agente. Aqui você instala e entra na sua conta sem sair do app:
                tudo roda no terminal abaixo, e senhas e chaves ficam só com o programa de cada agente.
              </p>
            </div>
          </div>

          <div className="setup-bar">
            {maquinas.length > 0 && (
              <Select down value={onde} onChange={(v) => { if (acao) fecharTerminal(); setOnde(v); }}
                options={[{ id: "local", label: "Este computador", icon: Laptop }, ...maquinas.map((m) => ({ id: m.id, label: m.name, hint: m.target, icon: Server }))]} />
            )}
            <span className="grow" />
            <button className="btn sm" onClick={verificar} disabled={verificando}>
              <RefreshCw size={13} className={verificando ? "spin" : ""} /> Verificar de novo
            </button>
          </div>

          {erro && <div className="notice error"><AlertCircle size={13} /> {erro}</div>}

          <div className="setup-grid">
            {AGENTES.map((a) => {
              const v = sit?.[a];
              const r = RECEITAS[a];
              const semNpm = r.precisa === "npm" && v?.sondagem.npm === false && v.estado === "nao-instalado";
              const precisaInstalar = v && (v.estado === "nao-instalado" || v.estado === "falta-adaptador");
              const podeEntrar = v && (v.estado === "falta-entrar" || (v.estado === "pronto" && r.entrarOpcional));
              const ativo = acao?.agente === a;
              return (
                <div key={a} className={`setup-card ${v?.estado ?? ""} ${ativo ? "ativo" : ""}`}>
                  <div className="setup-card-head">
                    <EngineBadge engine={a} size={28} />
                    <div className="setup-card-title">
                      <b>{adapterOf(a).label}</b>
                      {v ? (
                        <span className={`setup-st ${v.estado}`}>
                          {v.estado === "pronto" ? <CheckCircle2 size={12} /> : <CircleDashed size={12} />} {ROTULO[v.estado]}
                        </span>
                      ) : <span className="setup-st"><Loader2 size={12} className="spin" /> verificando…</span>}
                    </div>
                    <button className="icon-btn" title="Documentação oficial" onClick={() => abrirNoNavegador(r.docs)}><ExternalLink size={14} /></button>
                  </div>
                  {v?.detalhe && <div className="setup-det">{v.detalhe}</div>}
                  {semNpm && (
                    <div className="setup-det warn">
                      Precisa do Node.js. <button className="link" onClick={() => abrirNoNavegador("https://nodejs.org/pt-br/download")}>Baixar no site oficial</button> e depois verifique de novo.
                    </div>
                  )}
                  {v && (precisaInstalar || podeEntrar) && (
                    <div className="setup-actions">
                      <code title="Comando que vai rodar no terminal">
                        {precisaInstalar ? comandoInstalar(a, ehWindows(onde), v.sondagem) : comandoEntrar(a, v.sondagem)}
                      </code>
                      {precisaInstalar
                        ? <button className="btn sm primary" disabled={semNpm} onClick={() => rodar(a, "instalar")}><Download size={13} /> Instalar</button>
                        : <button className={`btn sm ${v.estado === "pronto" ? "" : "primary"}`} onClick={() => rodar(a, "entrar")}>
                            <LogIn size={13} /> {v.estado === "pronto" ? "Conectar conta (opcional)" : "Entrar"}
                          </button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {acao && (
            <div className="setup-term">
              <div className="setup-term-head">
                <TerminalSquare size={14} />
                <span>{acao.tipo === "instalar" ? "Instalando" : "Entrando no"} {adapterOf(acao.agente).label}</span>
                <span className="faint">· responda aqui o que for pedido; Ctrl+C cancela</span>
                <span className="grow" />
                <button className="btn sm" onClick={fecharTerminal}>Fechar terminal</button>
              </div>
              <div className="setup-term-body">
                <TerminalPane key={acao.id} id={acao.id} cwd={acao.pasta} command={acao.comando} focus />
              </div>
            </div>
          )}

          <div className="setup-foot">
            <span className="muted">{sit ? `${prontos} de ${AGENTES.length} prontos` : ""}</span>
            <span className="grow" />
            <button className="btn primary" onClick={onClose} disabled={!prontos}>Começar a usar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
