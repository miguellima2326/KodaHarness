import { useEffect, useState } from "react";
import { Loader2, Wrench, X, AlertCircle } from "lucide-react";
import { carregarPreparacao, salvarPreparacao, type PrepCarregada } from "../worktree";
import { caminhoValido, ARQUIVO_REPO, type Preparacao } from "../worktree-logic";
import { focoNaJanela } from "../foco";

const ORIGEM = {
  repositorio: `Vem do arquivo ${ARQUIVO_REPO} do repositório (vale para todo o time).`,
  koda: "Guardada neste Koda.",
  sugerida: "Sugerida pelos arquivos do projeto. Confira antes de usar.",
};

/** "Preparação do projeto" (specs/006, História 3): arquivos a copiar e comandos. */
export function PrepDialog({ raiz, nome, onClose, onSalvo }: { raiz: string; nome: string; onClose: () => void; onSalvo?: (p: Preparacao) => void }) {
  const [c, setC] = useState<PrepCarregada | null>(null);
  const [copiar, setCopiar] = useState("");
  const [preparar, setPreparar] = useState("");
  const [rodar, setRodar] = useState("");
  const [limpar, setLimpar] = useState("");
  const [noRepo, setNoRepo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    carregarPreparacao(raiz).then((r) => {
      setC(r);
      setCopiar(r.prep.copiar.join("\n"));
      setPreparar(r.prep.preparar);
      setRodar(r.prep.rodar);
      setLimpar(r.prep.limpar);
      setNoRepo(r.origem === "repositorio");
    }).catch((e) => setErro(String(e)));
  }, [raiz]);

  const linhas = copiar.split("\n").map((l) => l.trim()).filter(Boolean);
  const ruins = linhas.filter((l) => !caminhoValido(l));

  const salvar = async () => {
    const p: Preparacao = { copiar: linhas, preparar: preparar.trim(), rodar: rodar.trim(), limpar: limpar.trim() };
    setSalvando(true);
    setErro("");
    try {
      await salvarPreparacao(raiz, p, noRepo);
      onSalvo?.(p);
      onClose();
    } catch (e) {
      setErro(String(e).replace(/^Error: /, ""));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !salvando && onClose()}>
      <div className="modal prep-modal" tabIndex={-1} ref={focoNaJanela}>
        <div className="modal-head">
          <h2><Wrench size={16} /> Preparação do projeto · {nome}</h2>
          <button className="icon-btn" onClick={onClose} disabled={salvando}><X size={16} /></button>
        </div>
        {!c && !erro ? <div className="loading"><Loader2 size={16} className="spin" /> Olhando o projeto…</div> : (
          <div className="prep-body">
            {c && <p className="faint">{ORIGEM[c.origem]} Roda em cada worktree novo deste repositório.</p>}
            <label className="field-label">Arquivos a copiar</label>
            <small className="prep-hint">Do repositório principal para cada worktree novo, um por linha (aceita * e ?). Só os que ainda não existem lá; nunca saem da máquina.</small>
            <textarea className="input mono" rows={3} value={copiar} onChange={(e) => setCopiar(e.target.value)} spellCheck={false} placeholder=".env*" />
            {ruins.length > 0 && <div className="notice error"><AlertCircle size={13} /> Só caminhos dentro do repositório: {ruins.join(", ")}</div>}
            <label className="field-label">Preparar</label>
            <small className="prep-hint">Roda no terminal da sessão logo depois de criar o worktree. A primeira mensagem espera ele terminar.</small>
            <input className="input mono" value={preparar} onChange={(e) => setPreparar(e.target.value)} spellCheck={false} placeholder={c?.sugerida.preparar || "pnpm install"} />
            <label className="field-label">Rodar</label>
            <small className="prep-hint">Botão Rodar da sessão. Cada worktree tem uma porta própria em <code>PORT</code> e <code>KODA_PORT</code>; Vite e Astro precisam de <code>--port $KODA_PORT</code>.</small>
            <input className="input mono" value={rodar} onChange={(e) => setRodar(e.target.value)} spellCheck={false} placeholder={c?.sugerida.rodar || "pnpm dev"} />
            <label className="field-label">Limpar <span className="faint">(opcional)</span></label>
            <small className="prep-hint">Roda antes de o Koda remover o worktree.</small>
            <input className="input mono" value={limpar} onChange={(e) => setLimpar(e.target.value)} spellCheck={false} placeholder="docker compose down" />
            <label className="prep-repo">
              <input type="checkbox" checked={noRepo} onChange={(e) => setNoRepo(e.target.checked)} />
              <span>Salvar no repositório (<code>{ARQUIVO_REPO}</code>) para o time usar a mesma. O commit fica com você.</span>
            </label>
            {erro && <div className="notice error"><AlertCircle size={13} /> {erro}</div>}
            <div className="modal-foot">
              <button className="btn" onClick={onClose} disabled={salvando}>Cancelar</button>
              <button className="btn primary" onClick={salvar} disabled={salvando || ruins.length > 0}>
                {salvando ? <Loader2 size={13} className="spin" /> : null} Salvar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
