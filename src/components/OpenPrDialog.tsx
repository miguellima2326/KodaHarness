import { useEffect, useState } from "react";
import { X, GitPullRequest, GitBranch, AlertTriangle, ExternalLink, Check } from "lucide-react";
import { Select } from "./Select";
import { abrirNoNavegador, abrirPr, branchAtual, branchesExistentes, branchesRemotas, chavePreferencia, type ResultadoPr } from "../github";
import { comCloses, tituloDoPr, type IssueVinculada } from "../issue-logic";
import { destinoSugerido, nomeDeBranch, precisaBranchNova, textoSugerido } from "../github-logic";
import { focoNaJanela } from "../foco";

/** Formulário do "Abrir PR": título, descrição e destino, já sugeridos (FR-002). */
export function OpenPrDialog({ cwd, repo, branchPadrao, tituloSessao, arquivos, issue, onClose, onDone }: {
  cwd: string;
  repo: string;
  branchPadrao: string;
  tituloSessao: string;
  arquivos: string[];
  /** Issue da sessão: título vem dela e a descrição ganha "Closes #N" (specs/009). */
  issue?: IssueVinculada;
  onClose: () => void;
  onDone: (url: string) => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [destino, setDestino] = useState("");
  const [remotas, setRemotas] = useState<string[]>([]);
  const [branchNova, setBranchNova] = useState<string | null>(null);
  const [atual, setAtual] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [res, setRes] = useState<ResultadoPr | null>(null);

  useEffect(() => {
    (async () => {
      const t = textoSugerido(issue ? tituloDoPr(issue) : tituloSessao, arquivos);
      if (issue) t.descricao = comCloses(t.descricao, issue.numero);
      setTitulo(t.titulo);
      setDescricao(t.descricao);
      const [rem, at, exist] = await Promise.all([branchesRemotas(cwd), branchAtual(cwd), branchesExistentes(cwd)]);
      setRemotas(rem.length ? rem : [branchPadrao]);
      setAtual(at);
      let pref: string | null = null;
      try { pref = localStorage.getItem(chavePreferencia(repo)); } catch { /* sem armazenamento */ }
      setDestino(destinoSugerido(pref, rem, branchPadrao));
      setBranchNova(precisaBranchNova(at, branchPadrao) ? nomeDeBranch(t.titulo, exist) : null);
    })();
    // Sugestões calculadas só ao abrir: não sobrescrever o que a pessoa já digitou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enviar = async () => {
    if (!titulo.trim() || !destino) return;
    setEnviando(true);
    setRes(null);
    const r = await abrirPr(cwd, repo, { titulo: titulo.trim(), descricao, destino, branchNova })
      .catch((e) => ({ ok: false, etapa: "abrir o PR", erro: String(e) }) as ResultadoPr);
    setEnviando(false);
    setRes(r);
    if (r.ok) onDone(r.url);
  };

  const origem = branchNova ?? atual;
  const mesma = !!origem && origem === destino;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !enviando && onClose()}>
      <div className="modal pr-modal" tabIndex={-1} ref={focoNaJanela}>
        <div className="modal-head">
          <h2><GitPullRequest size={16} /> Abrir pull request</h2>
          <button className="icon-btn" onClick={onClose} disabled={enviando}><X size={16} /></button>
        </div>

        {res?.ok ? (
          <div className="pr-done">
            <Check size={18} />
            <div>
              <b>{res.reaproveitado ? "PR atualizado com os commits novos." : "PR aberto."}</b>
              <button className="pr-link" onClick={() => abrirNoNavegador(res.url)}>{res.url} <ExternalLink size={12} /></button>
              <small>O merge fica com você, no GitHub.</small>
            </div>
          </div>
        ) : (
          <>
            <div className="pr-route">
              <GitBranch size={13} />
              <code>{origem || "…"}</code>
              {branchNova && <span className="pr-new">nova</span>}
              <span className="faint">→</span>
              <Select value={destino} down onChange={setDestino} options={remotas.map((b) => ({ id: b, label: b }))} title="Branch de destino" />
            </div>
            {branchNova && (
              <p className="pr-hint">Você está em <code>{atual}</code>; vou criar a branch <code>{branchNova}</code> a partir dela.</p>
            )}

            <div className="field-label">Título</div>
            <input className="input pr-input" value={titulo} onChange={(e) => setTitulo(e.target.value)} disabled={enviando} autoFocus />
            <div className="field-label">Descrição</div>
            <textarea className="input pr-input" rows={6} value={descricao} onChange={(e) => setDescricao(e.target.value)} disabled={enviando} />

            <p className="pr-hint">
              {arquivos.length > 0
                ? `Faço o commit de ${arquivos.length} ${arquivos.length === 1 ? "arquivo" : "arquivos"} com a sua identidade git, envio e abro o PR.`
                : "Envio os commits da branch e abro o PR."}
            </p>
            {mesma && <div className="notice error"><AlertTriangle size={13} /> A branch de origem e a de destino são a mesma.</div>}
            {res && !res.ok && (
              <div className="notice error"><AlertTriangle size={13} /> Não consegui {res.etapa}: {res.erro}{res.etapa !== "criar a branch" && res.etapa !== "preparar o commit" ? "\nO commit continua guardado na branch local." : ""}</div>
            )}

            <div className="modal-foot">
              <button className="btn" onClick={onClose} disabled={enviando}>Cancelar</button>
              <button className="btn primary" onClick={enviar} disabled={enviando || !titulo.trim() || !destino || mesma}>
                <GitPullRequest size={14} /> {enviando ? "Enviando…" : "Abrir PR"}
              </button>
            </div>
          </>
        )}
        {res?.ok && (
          <div className="modal-foot"><button className="btn primary" onClick={onClose}>Fechar</button></div>
        )}
      </div>
    </div>
  );
}
