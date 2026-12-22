import { useEffect, useMemo, useState } from "react";
import { X, BarChart3 } from "lucide-react";
import type { EngineId, Session } from "../types";
import { adapterOf } from "../engines";
import { EngineBadge } from "./EngineBadge";
import { projectName } from "./Sidebar";
import { lerRegistro } from "../gasto";
import { fmtCusto, fmtTokens, totalTokens, visao, type Totais } from "../gasto-logic";

/** Tela "Uso" (specs/008, História 3): totais por agente, projeto e dia, e as sessões que mais gastaram. */
export function UsoView({ sessoes, home, onAbrir, onClose }: { sessoes: Session[]; home: string; onAbrir: (id: string) => void; onClose: () => void }) {
  const [dias, setDias] = useState(Number(localStorage.getItem("koda.uso.dias")) || 7);
  const [reg, setReg] = useState(lerRegistro);
  useEffect(() => {
    const f = () => setReg(lerRegistro());
    window.addEventListener("koda-gasto", f);
    return () => window.removeEventListener("koda-gasto", f);
  }, []);
  const v = useMemo(() => visao(reg, dias), [reg, dias]);
  const desde = Date.now() - dias * 86400000;
  const top = sessoes.filter((s) => s.gasto && s.gasto.em >= desde && totalTokens(s.gasto) > 0)
    .sort((a, b) => (b.gasto!.custo ?? 0) - (a.gasto!.custo ?? 0) || totalTokens(b.gasto!) - totalTokens(a.gasto!)).slice(0, 8);
  const maxDia = Math.max(1, ...v.porDia.map((d) => d.tokens));
  const valor = (t: Totais) => <>{fmtTokens(t.tokens)} tokens{t.temCusto && <> · <b>{fmtCusto(t.custo)}</b></>}</>;
  const ordenado = (m: Record<string, Totais>) => Object.entries(m).sort((a, b) => b[1].custo - a[1].custo || b[1].tokens - a[1].tokens);
  const mudarDias = (d: number) => { setDias(d); localStorage.setItem("koda.uso.dias", String(d)); };

  return (
    <div className="settings uso-view">
      <header className="chat-head" data-tauri-drag-region>
        <BarChart3 size={18} className="cmp-ico" />
        <div className="chat-title"><h1>Uso</h1><div className="chat-sub">Tokens e custo informados pelos agentes nas sessões do Koda</div></div>
        <div className="seg">
          {[7, 30].map((d) => <button key={d} className={`chip ${dias === d ? "sel" : ""}`} onClick={() => mudarDias(d)}>{d} dias</button>)}
        </div>
        <button className="icon-btn" onClick={onClose}><X size={16} /></button>
      </header>
      <div className="uso-body">
        {v.total.tokens === 0 ? (
          <div className="hint">Nada registrado nos últimos {dias} dias. Os números aparecem conforme os agentes respondem.</div>
        ) : (
          <>
            <div className="uso-cards">
              <div className="uso-card"><small>Total</small><b>{fmtTokens(v.total.tokens)} tokens</b>{v.total.temCusto && <span>{fmtCusto(v.total.custo)} informados</span>}</div>
              {ordenado(v.porAgente).map(([a, t]) => (
                <div key={a} className="uso-card"><small><EngineBadge engine={a as EngineId} size={12} /> {adapterOf(a as EngineId).label}</small><b>{fmtTokens(t.tokens)} tokens</b><span>{t.temCusto ? fmtCusto(t.custo) : "sem custo informado"}</span></div>
              ))}
            </div>

            <h3>Por dia</h3>
            <div className="uso-dias">
              {v.porDia.map((d) => (
                <div key={d.dia} className="uso-dia" title={`${d.dia.split("-").reverse().join("/")}: ${fmtTokens(d.tokens)} tokens${d.custo ? ` · ${fmtCusto(d.custo)}` : ""}`}>
                  <div className="uso-barra"><div style={{ height: `${Math.round((d.tokens / maxDia) * 100)}%` }} /></div>
                  <small>{dias <= 7 ? new Date(d.dia + "T12:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") : d.dia.slice(8)}</small>
                </div>
              ))}
            </div>

            <h3>Por projeto</h3>
            <div className="uso-lista">
              {ordenado(v.porProjeto).map(([p, t]) => <div key={p} className="uso-linha" title={p}><span>{projectName(p, home)}</span><span>{valor(t)}</span></div>)}
            </div>

            {top.length > 0 && (
              <>
                <h3>Sessões que mais gastaram</h3>
                <div className="uso-lista">
                  {top.map((s) => (
                    <button key={s.localId} className="uso-linha uso-sessao" onClick={() => onAbrir(s.localId)}>
                      <span><EngineBadge engine={s.engine} size={13} /> {s.title} <small className="faint">· {projectName(s.cwd, home)}</small></span>
                      <span>{fmtTokens(totalTokens(s.gasto!))} tokens{s.gasto!.custo != null && <> · <b>{fmtCusto(s.gasto!.custo)}</b></>}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <p className="faint uso-nota">
          Custo só aparece quando o agente informa (o Claude informa; em assinatura é o equivalente na API). O Codex informa só tokens.
          Sessões rodadas fora do Koda, no terminal, não entram aqui.
        </p>
      </div>
    </div>
  );
}
