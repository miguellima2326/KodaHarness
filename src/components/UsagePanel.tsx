import { useEffect, useState } from "react";
import type { EngineId } from "../types";
import { adapterOf } from "../engines";
import { haQuanto, quandoRenova, renovou, semUso, type Uso } from "../usage-logic";

/** Limites do agente em uso: janelas (5 h, semana, 30 dias…), quando renovam e créditos (specs/005, História 4). */
export function UsagePanel({ engine, uso, onGastos }: { engine: EngineId; uso?: Uso; onGastos?: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const nome = adapterOf(engine).label.split(" ")[0];
  const agora = Date.now();
  return (
    <div className="usage">
      <div className="usage-head">
        <span>Uso · {nome}{uso?.plano ? ` · ${uso.plano}` : ""}</span>
        {uso && <span className="faint" title={new Date(uso.em).toLocaleString("pt-BR")}>{haQuanto(uso.em, agora)}</span>}
        {onGastos && <button className="usage-link" onClick={onGastos} title="Tokens e custo por agente, projeto e dia">Gastos</button>}
      </div>
      {!uso ? <div className="usage-none">{semUso(engine)}</div> : (
        <>
          {uso.janelas.map((j) => {
            const zerou = renovou(j, agora);
            const pct = zerou ? 0 : j.pct;
            return (
              <div key={j.nome} className="usage-win">
                <div className="usage-label">
                  <span>{j.nome}</span>
                  <span>{zerou ? "renovou" : `${pct}%`}{!zerou && j.renovaEm ? ` · renova ${quandoRenova(j.renovaEm, agora)}` : ""}</span>
                </div>
                <div className="bar"><div className={`fill ${pct >= 90 ? "hot" : pct >= 70 ? "warm" : ""}`} style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
          {uso.extras && <div className="usage-extra">{uso.extras}</div>}
        </>
      )}
    </div>
  );
}
