import { useEffect, useRef, useState } from "react";
import { Coins, AlertTriangle } from "lucide-react";
import type { Session } from "../types";
import { LIMITE_CONTEXTO, fmtCusto, fmtTokens, pctContexto, resumoGasto, temDados, totalTokens } from "../gasto-logic";
import { fmtVelocidade, velocidadeAoVivo } from "../ritmo-logic";

/** Resumo de tokens/custo/contexto no cabeçalho da conversa, com detalhe ao clicar (specs/008). */
export function GastoChip({ s, onSend }: { s: Session; onSend: (t: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const f = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    window.addEventListener("mousedown", f);
    return () => window.removeEventListener("mousedown", f);
  }, [aberto]);
  const g = s.gasto;
  const aoVivo = s.status === "running" ? velocidadeAoVivo(s.ritmo) : undefined;
  // Primeiro turno: ainda não há gasto, só a velocidade.
  if (!temDados(g)) return aoVivo === undefined ? null : <span className="gasto-chip so-ritmo" title="Velocidade estimada">{resumoGasto(g, aoVivo)}</span>;
  const pct = pctContexto(g);
  const cheio = pct != null && pct >= LIMITE_CONTEXTO;
  const linhas: [string, string][] = [
    ["Entrada", fmtTokens(g!.entrada)], ["Saída", fmtTokens(g!.saida)],
    ["Cache lido", fmtTokens(g!.cacheLido)], ["Cache criado", fmtTokens(g!.cacheCriado)],
  ];
  if (g!.raciocinio) linhas.push(["Raciocínio (já na saída)", fmtTokens(g!.raciocinio)]);
  return (
    <div className="gasto" ref={raiz}>
      <button className={`gasto-chip ${cheio ? "cheio" : ""}`} onClick={() => setAberto(!aberto)} title="Tokens, custo e velocidade desta sessão">
        {cheio ? <AlertTriangle size={12} /> : <Coins size={12} />} {resumoGasto(g, aoVivo)}
      </button>
      {aberto && (
        <div className="gasto-pop">
          <div className="gasto-total">
            <b>{fmtTokens(totalTokens(g!))} tokens</b>
            {g!.custo != null && <span>{fmtCusto(g!.custo)}{g!.assinatura && <small> equivalente na API</small>}</span>}
          </div>
          {g!.custo == null && <p className="faint gasto-nota">{s.engine === "codex" ? "O Codex não informa custo; aqui só os tokens." : "Este agente não informou custo."}</p>}
          {g!.assinatura && <p className="faint gasto-nota">Você usa assinatura: esse valor é quanto custaria na API, não uma cobrança.</p>}
          <dl className="gasto-dl">
            {linhas.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            {g!.ultimo && <div><dt>Último turno</dt><dd>{fmtTokens(g!.ultimo.tokens)}{g!.ultimo.custo != null ? ` · ${fmtCusto(g!.ultimo.custo)}` : ""}</dd></div>}
            {g!.velocidade && <div title="Só conta o tempo em que o agente está escrevendo"><dt>Velocidade do último turno</dt><dd>{fmtVelocidade(g!.velocidade)}</dd></div>}
            {g!.modelo && <div><dt>Modelo</dt><dd>{g!.modelo}</dd></div>}
            <div><dt>Turnos</dt><dd>{g!.turnos}</dd></div>
          </dl>
          {g!.contexto && (
            <div className="gasto-ctx">
              <div className="gasto-ctx-top"><span>Contexto</span><span>{fmtTokens(g!.contexto.usado)} de {fmtTokens(g!.contexto.janela)} ({pct}%)</span></div>
              <div className="bar"><div className={`fill ${cheio ? "hot" : pct! >= 60 ? "warm" : ""}`} style={{ width: `${pct}%` }} /></div>
              {cheio && (
                <div className="gasto-sug">
                  <span>O contexto está quase cheio: o agente começa a esquecer o início da conversa.</span>
                  {s.engine === "claude"
                    ? <button className="btn sm primary" disabled={s.status === "running"} onClick={() => { onSend("/compact"); setAberto(false); }}>Compactar agora</button>
                    : <span className="faint">Comece uma sessão nova e cole um resumo do que já foi feito.</span>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
