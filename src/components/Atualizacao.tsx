import { useState } from "react";
import { AlertCircle, Download, ExternalLink, Loader2, RotateCw, X } from "lucide-react";
import { atualizar, cancelar, depois, reiniciar, useAtualizacao } from "../atualizacao";
import { mostrarAviso, novidadesDesde, porcentagem } from "../atualizacao-logic";
import { Markdown } from "./Message";

/** Aviso de versão nova na barra lateral (specs/021, Histórias 1 e 3). */
export function AvisoAtualizacao() {
  const e = useAtualizacao();
  const [notas, setNotas] = useState(false);
  if (!mostrarAviso(e)) return null;
  const v = e.achada!;
  const pagina = e.info?.modo === "pagina";
  const pct = porcentagem(e);
  const texto = novidadesDesde(v.notas, e.info?.versao ?? "0.0.0");
  const t = e.terminais ?? 0;
  const botao = pagina
    ? <button className="btn sm primary" onClick={atualizar}><ExternalLink size={12} /> Abrir página</button>
    : <button className="btn sm primary" onClick={atualizar}><Download size={12} /> {e.fase === "erro" ? "Tentar de novo" : "Atualizar"}</button>;
  return (
    <div className="atu" role="status">
      <div className="atu-head">
        {e.fase === "erro" ? <AlertCircle size={14} className="atu-ruim" /> : <Download size={14} />}
        <span>Koda {v.versao}</span>
        {texto && <button className="link" onClick={() => setNotas(true)}>O que mudou</button>}
      </div>
      {e.fase === "disponivel" && <div className="atu-acoes">{botao}<button className="btn sm" onClick={depois}>Depois</button></div>}
      {e.fase === "erro" && <>
        <div className="atu-txt atu-ruim">{e.erro}</div>
        <div className="atu-acoes">{botao}<button className="btn sm" onClick={depois}>Depois</button></div>
      </>}
      {e.fase === "baixando" && <>
        <div className="atu-barra" role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct ?? 0}%` }} /></div>
        <div className="atu-acoes"><span className="atu-txt grow">Baixando{pct != null ? ` ${pct}%` : "…"}</span><button className="btn sm" onClick={cancelar}>Cancelar</button></div>
      </>}
      {e.fase === "esperando" && <>
        <div className="atu-txt">Atualiza quando os agentes terminarem.</div>
        <div className="atu-acoes"><button className="btn sm" onClick={cancelar}>Cancelar</button></div>
      </>}
      {e.fase === "confirmar" && <>
        <div className="atu-txt">
          Pronto para reiniciar.
          {t > 0 && ` ${t === 1 ? "O comando rodando em 1 terminal será encerrado" : `Os comandos rodando em ${t} terminais serão encerrados`}.`}
        </div>
        <div className="atu-acoes">
          {/* Nesta ordem: o Reiniciar não nasce embaixo do mouse de quem ia clicar em Cancelar. */}
          <button className="btn sm" onClick={cancelar}>Agora não</button>
          <button className="btn sm primary" onClick={reiniciar}><RotateCw size={12} /> Reiniciar</button>
        </div>
      </>}
      {e.fase === "instalando" && <div className="atu-txt atu-linha"><Loader2 size={12} className="spin" /> Instalando. O Koda reabre sozinho.</div>}
      {notas && (
        <div className="overlay" onMouseDown={(x) => x.target === x.currentTarget && setNotas(false)}>
          <div className="modal atu-notas" role="dialog" aria-label="O que mudou" onKeyDown={(x) => { if (x.key === "Escape") setNotas(false); }}>
            <div className="modal-head"><h2>O que mudou</h2><button className="icon-btn" title="Fechar" autoFocus onClick={() => setNotas(false)}><X size={16} /></button></div>
            <div className="atu-notas-txt"><Markdown text={texto} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
