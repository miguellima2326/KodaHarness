import { useEffect, useState } from "react";
import { Eraser, History, Plus, X } from "lucide-react";
import type { Session } from "../types";
import { useSettings } from "../settings";
import { economiaDeLimpar, textoEconomia } from "../retorno-logic";

/** Avisos que a pessoa fechou, por conversa, e em que momento dela: um não fecha o outro. */
const fechados = { recap: new Map<string, number>(), tarefa: new Map<string, number>() };

/** Resumo de onde a conversa parou e o aviso de tarefa nova, acima da caixa (specs/026). */
export function AvisoRetorno({ s, onLimpar }: { s: Session; onLimpar: () => void }) {
  const cfg = useSettings();
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const ver = () => setAgora(Date.now());
    const t = setInterval(ver, 30_000);
    window.addEventListener("focus", ver);
    return () => { clearInterval(t); window.removeEventListener("focus", ver); };
  }, []);

  const aberto = (q: keyof typeof fechados) => fechados[q].get(s.localId) !== s.updatedMs;
  const fechar = (q: keyof typeof fechados) => { fechados[q].set(s.localId, s.updatedMs); setAgora(Date.now()); };
  const recap = cfg.recap !== false && aberto("recap") && s.status === "idle" ? s.recap : undefined;
  const economia = cfg.avisoTarefaNova !== false && aberto("tarefa") ? economiaDeLimpar(s, agora) : undefined;
  if (!recap && !economia) return null;
  const limpa = s.engine === "claude";
  return (
    <div className="retorno">
      {recap && (
        <div className="retorno-linha">
          <History size={13} />
          <span className="retorno-texto"><b>Onde parou:</b> {recap}</span>
          <button className="icon-btn sm" title="Fechar resumo" onClick={() => fechar("recap")}><X size={12} /></button>
        </div>
      )}
      {economia && (
        <div className="retorno-linha">
          {limpa ? <Eraser size={13} /> : <Plus size={13} />}
          <span className="retorno-texto">Tarefa nova? {limpa ? <><code>/clear</code> economiza</> : "Uma sessão nova economiza"} {textoEconomia(economia)}</span>
          <button className="btn sm" title={limpa ? "O agente esquece esta conversa. Ela continua no histórico." : "Abre outra sessão nesta pasta, com o mesmo agente. Esta continua na lista."} onClick={onLimpar}>
            {limpa ? "Limpar conversa" : "Sessão nova"}
          </button>
          <button className="icon-btn sm" title="Fechar aviso" onClick={() => fechar("tarefa")}><X size={12} /></button>
        </div>
      )}
    </div>
  );
}
