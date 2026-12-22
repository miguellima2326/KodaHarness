import { useEffect, useMemo, useState } from "react";
import { X, CircleDot, Search, Loader2, AlertCircle, MessageSquare, User, Tag } from "lucide-react";
import type { Session } from "../types";
import { ghEstado, listarIssues, lerUmaIssue } from "../github";
import { filtrar, type IssueCompleta, type IssueResumo } from "../issue-logic";
import { Select } from "./Select";

const IS_WIN = navigator.userAgent.includes("Windows");

/** "A partir de uma issue" (specs/009, História 1): lista as issues abertas do repositório. */
export function IssuePicker({ cwd, sessoes, onEscolher, onAbrirSessao, onClose }: {
  cwd: string;
  sessoes: Session[];
  onEscolher: (i: IssueCompleta, avisar: boolean) => void;
  onAbrirSessao?: (localId: string) => void;
  onClose: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [lista, setLista] = useState<IssueResumo[] | null>(null);
  const [busca, setBusca] = useState("");
  const [minhas, setMinhas] = useState(localStorage.getItem("koda.issues.minhas") === "1");
  const [rotulo, setRotulo] = useState("");
  const [abrindo, setAbrindo] = useState<number | null>(null);
  const [avisar, setAvisar] = useState(localStorage.getItem("koda.issues.avisar") === "1");
  const [repo, setRepo] = useState("");

  useEffect(() => {
    let vivo = true;
    setLista(null); setErro(null);
    (async () => {
      const g = await ghEstado(cwd);
      if (!vivo) return;
      if (g.tipo !== "ok") {
        setErro(g.tipo === "sem-gh" ? `Instale a CLI do GitHub (${IS_WIN ? "winget install --id GitHub.cli" : "cli.github.com"}) para listar issues.`
          : g.tipo === "sem-login" ? "Entre no GitHub pela CLI (gh auth login, no terminal) para listar issues."
          : "Esta pasta não é um repositório no GitHub.");
        return;
      }
      setRepo(g.repo.nomeComDono);
      const r = await listarIssues(cwd, { minhas, rotulo: rotulo || undefined });
      if (!vivo) return;
      if (!r.ok) setErro(r.erro); else setLista(r.issues);
    })();
    return () => { vivo = false; };
  }, [cwd, minhas, rotulo]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const rotulos = useMemo(() => [...new Set((lista ?? []).flatMap((i) => i.labels.map((l) => l.name)))].sort(), [lista]);
  const vistas = filtrar(lista ?? [], busca);
  const sessaoDa = (n: number) => sessoes.find((s) => s.issue?.numero === n && s.issue.url.includes(`/${repo}/`));

  const escolher = async (i: IssueResumo) => {
    setAbrindo(i.number);
    const c = await lerUmaIssue(cwd, i.number);
    setAbrindo(null);
    if (!c) return setErro(`Não consegui abrir a issue #${i.number}.`);
    localStorage.setItem("koda.issues.avisar", avisar ? "1" : "0");
    onEscolher(c, avisar);
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal issue-modal">
        <div className="modal-head">
          <h2><CircleDot size={16} /> Começar a partir de uma issue{repo && <small className="faint"> · {repo}</small>}</h2>
          <button className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>
        {erro ? <div className="notice error"><AlertCircle size={13} /> {erro}</div> : (
          <>
            <div className="issue-filtros">
              <div className="search grow-search"><Search size={14} /><input autoFocus placeholder="Buscar por número, título ou rótulo…" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
              <button className={`chip ${minhas ? "sel" : ""}`} onClick={() => { setMinhas(!minhas); localStorage.setItem("koda.issues.minhas", !minhas ? "1" : "0"); }}><User size={12} /> Minhas</button>
              {rotulos.length > 0 && (
                <Select down value={rotulo} onChange={setRotulo}
                  options={[{ id: "", label: "Todos os rótulos", icon: Tag }, ...rotulos.map((r) => ({ id: r, label: r }))]} />
              )}
            </div>
            <div className="issue-lista">
              {!lista ? <div className="loading"><Loader2 size={14} className="spin" /> Buscando issues…</div>
                : vistas.length === 0 ? <div className="hint">{lista.length === 0 ? (minhas ? "Nenhuma issue aberta atribuída a você." : "Nenhuma issue aberta.") : "Nada encontrado."}</div>
                : vistas.map((i) => {
                  const s = sessaoDa(i.number);
                  return (
                    <div key={i.number} className="issue-item">
                      <button className="issue-main" disabled={abrindo != null} onClick={() => escolher(i)}>
                        <span className="issue-num">#{i.number}</span>
                        <span className="issue-tit">{i.title}</span>
                        <span className="issue-meta">
                          {i.labels.slice(0, 3).map((l) => <span key={l.name} className="issue-label">{l.name}</span>)}
                          {i.assignees.length > 0 && <span title={i.assignees.map((a) => a.login).join(", ")}><User size={11} /> {i.assignees[0].login}</span>}
                          {i.comments > 0 && <span><MessageSquare size={11} /> {i.comments}</span>}
                          {abrindo === i.number && <Loader2 size={12} className="spin" />}
                        </span>
                      </button>
                      {s && onAbrirSessao && (
                        <button className="btn sm issue-ja" title="Já existe uma sessão para esta issue" onClick={() => onAbrirSessao(s.localId)}>Abrir a sessão existente</button>
                      )}
                    </div>
                  );
                })}
            </div>
            <label className="issue-avisar">
              <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
              Avisar na issue: comentar "Em andamento no Koda" e me atribuir (com a sua conta do gh)
            </label>
          </>
        )}
      </div>
    </div>
  );
}
