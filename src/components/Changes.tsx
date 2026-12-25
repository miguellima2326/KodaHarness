import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, ChevronDown, RefreshCw, GitBranch, GitCommitHorizontal, Send, X, MessageSquare, Check, FolderGit2, Trash2, AlertTriangle, Hand } from "lucide-react";
import type { FilePatch } from "../types";
import { limparWorktree } from "../worktree";
import { commitAll, commitArquivos, fileDiff, removeWorktree, repoState, worktreeInfo, type ChangedFile, type RepoState, type WorktreeInfo } from "../git";
import { DiffView, type LineRef } from "./Code";
import { GithubBar } from "./GithubBar";
import type { IssueVinculada } from "../issue-logic";

type Note = { path: string; line: number; side: "old" | "new"; snippet: string; text: string };
const keyOf = (path: string, r: { line: number; side: string }) => `${path}:${r.side}:${r.line}`;

function dirtyNote(dirty: number) {
  if (dirty === 0) return " Não há alterações pendentes.";
  return (
    <b className="wt-warn"> {dirty} {dirty === 1 ? "arquivo alterado vai ser perdido" : "arquivos alterados vão ser perdidos"} (faça commit antes se quiser guardar).</b>
  );
}

const STATUS_LABEL: Record<ChangedFile["status"], string> = { M: "M", A: "A", D: "D", R: "R", "?": "N", U: "U" };
const STATUS_TITLE: Record<ChangedFile["status"], string> = {
  M: "Modificado", A: "Adicionado", D: "Apagado", R: "Renomeado", "?": "Novo (fora do git)", U: "Em conflito",
};

/** Painel de arquivos alterados no repositório da sessão: diff, comentários por linha e commit. */
export function ChangesPanel({ cwd, title, issue, refreshKey, busy, modo, onVerPedido, onSendReview, onClose, onWorktreeRemoved }: {
  /** Ao lado da conversa, por cima dela, ou guardado (fechado sem perder os comentários). */
  modo: "lado" | "cima" | "guardado";
  /** O agente espera a pessoa e o painel está cobrindo o pedido. */
  onVerPedido?: () => void;
  cwd: string;
  title: string;
  issue?: IssueVinculada;
  refreshKey: string;
  busy: boolean;
  onSendReview: (text: string) => void;
  onClose: () => void;
  onWorktreeRemoved: (msg: string) => void;
}) {
  const [wt, setWt] = useState<WorktreeInfo | null>(null);
  const [wtAsk, setWtAsk] = useState(false);
  const [wtBranch, setWtBranch] = useState(true);
  const [wtBusy, setWtBusy] = useState(false);
  const [wtErr, setWtErr] = useState("");
  const [repo, setRepo] = useState<RepoState | null>(null);
  const [open, setOpen] = useState<Record<string, FilePatch | "loading">>({});
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  // Desmarcados ficam de fora do commit (o padrão é entrar tudo).
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const refresh = useCallback(async () => {
    setLoading(true);
    const st = await repoState(cwd).catch(() => ({ kind: "none" }) as RepoState);
    setRepo(st);
    setWt(st.kind === "repo" ? await worktreeInfo(cwd).catch(() => null) : null);
    // atualiza os diffs abertos
    if (st.kind === "repo") {
      const next: Record<string, FilePatch | "loading"> = {};
      await Promise.all(
        Object.keys(openRef.current).map(async (p) => {
          const f = st.files.find((x) => x.path === p);
          if (f) next[p] = await fileDiff(st.root, f, st.hasHead).catch(() => ({ path: p, kind: "update", hunks: [] }) as FilePatch);
        }),
      );
      setOpen(next);
    }
    setLoading(false);
  }, [cwd]);

  useEffect(() => { refresh(); }, [refresh, refreshKey]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 8000);
    return () => clearInterval(t);
  }, [refresh]);

  if (!repo) return <aside className={`changes ${modo}`}><div className="changes-empty">Lendo o repositório…</div></aside>;

  const toggle = async (f: ChangedFile) => {
    if (repo.kind !== "repo") return;
    if (open[f.path]) {
      const n = { ...open };
      delete n[f.path];
      setOpen(n);
      return;
    }
    setOpen({ ...open, [f.path]: "loading" });
    const p = await fileDiff(repo.root, f, repo.hasHead).catch(() => ({ path: f.path, kind: "update", hunks: [] }) as FilePatch);
    setOpen((o) => ({ ...o, [f.path]: p }));
  };

  const startNote = (path: string, r: LineRef) => {
    const k = keyOf(path, r);
    setEditing(k);
    setDraft(notes[k]?.text ?? "");
  };
  const saveNote = (path: string, r: LineRef) => {
    const k = keyOf(path, r);
    const n = { ...notes };
    if (draft.trim()) n[k] = { path, line: r.line, side: r.side, snippet: r.text.trim(), text: draft.trim() };
    else delete n[k];
    setNotes(n);
    setEditing(null);
    setDraft("");
  };

  const noteList = Object.values(notes);

  const doRemoveWt = async () => {
    if (!wt) return;
    setWtBusy(true);
    setWtErr("");
    // Comando de limpeza do projeto antes de remover (specs/006, FR-008).
    const falhaLimpeza = await limparWorktree(wt.path, wt.mainRoot).catch((e) => String(e));
    const r = await removeWorktree(wt, { force: wt.dirty > 0, deleteBranch: wtBranch });
    setWtBusy(false);
    if (!r.ok) return setWtErr(r.error ?? "Não consegui remover o worktree.");
    let msg = `Worktree removido: ${wt.path}.`;
    if (wtBranch && !r.branchKept) msg += ` Branch ${wt.branch} apagada.`;
    if (falhaLimpeza) msg += ` A limpeza deu erro: ${falhaLimpeza}`;
    if (r.branchKept) msg += ` A branch ${r.branchKept} foi mantida porque ainda não entrou em nenhuma outra (apague com git branch -D se não precisar).`;
    onWorktreeRemoved(msg);
  };

  const sendReview = () => {
    const byFile = new Map<string, Note[]>();
    for (const n of noteList) byFile.set(n.path, [...(byFile.get(n.path) ?? []), n]);
    let text = "Revisei suas alterações. Ajuste o seguinte:\n";
    for (const [path, ns] of byFile) {
      text += `\n**${repo.kind === "repo" ? path.replace(repo.root + "/", "") : path}**\n`;
      for (const n of ns.sort((a, b) => a.line - b.line)) {
        const where = n.side === "old" ? `linha ${n.line} (removida)` : `linha ${n.line}`;
        text += `- ${where}: \`${n.snippet.slice(0, 120)}\`\n  → ${n.text.replace(/\n/g, "\n    ")}\n`;
      }
    }
    onSendReview(text);
    setNotes({});
  };

  const doCommit = async () => {
    if (repo.kind !== "repo" || !msg.trim()) return;
    const marcados = repo.files.filter((f) => !fora.has(f.path));
    if (!marcados.length) return;
    const r = marcados.length === repo.files.length ? await commitAll(repo.root, msg.trim()) : await commitArquivos(repo.root, msg.trim(), marcados);
    if (r.code === 0) {
      setToast({ ok: true, text: r.stdout.split("\n")[0] || "Commit feito." });
      setMsg("");
      setOpen({});
      setFora(new Set());
    } else setToast({ ok: false, text: (r.stderr || r.stdout).trim().split("\n").slice(-2).join(" ") });
    setTimeout(() => setToast(null), 5000);
    refresh();
  };

  const nMarcados = repo.kind === "repo" ? repo.files.filter((f) => !fora.has(f.path)).length : 0;
  const marcar = (path: string, sim: boolean) => setFora((a) => { const n = new Set(a); if (sim) n.delete(path); else n.add(path); return n; });

  const total = repo.kind === "repo"
    ? repo.files.reduce((a, f) => ({ add: a.add + f.added, del: a.del + f.removed }), { add: 0, del: 0 })
    : { add: 0, del: 0 };

  return (
    <aside className={`changes ${modo}`}>
      <div className="changes-head">
        <b>Alterações</b>
        {repo.kind === "repo" && <span className="changes-branch"><GitBranch size={12} /> <span title={repo.branch}>{repo.branch}</span></span>}
        <span className="grow" />
        <button className="icon-btn" title="Atualizar" onClick={refresh}><RefreshCw size={14} className={loading ? "spin" : ""} /></button>
        <button className="icon-btn" title="Fechar painel" onClick={onClose}><X size={15} /></button>
      </div>
      {onVerPedido && (
        <div className="changes-espera" role="status">
          <Hand size={14} /> <span>O agente está esperando você</span>
          <button className="btn sm" onClick={onVerPedido}>Ver</button>
        </div>
      )}

      {wt && (
        <div className={`wt-bar ${wtAsk ? "ask" : ""}`}>
          <div className="wt-bar-row">
            <FolderGit2 size={14} />
            <span>Worktree <b>{wt.branch}</b></span>
            <span className="grow" />
            {!wtAsk && <button className="btn sm" onClick={() => { setWtAsk(true); setWtErr(""); }}><Trash2 size={13} /> Remover</button>}
          </div>
          {wtAsk && (
            <div className="wt-confirm">
              <p>
                Apagar a pasta <code>{wt.path}</code>?
                {dirtyNote(wt.dirty)}
              </p>
              <label className="check">
                <input type="checkbox" checked={wtBranch} onChange={(e) => setWtBranch(e.target.checked)} />
                <span>
                  Apagar também a branch <code>{wt.branch}</code>
                  <small> (só se ela já tiver entrado em outra branch; senão fica guardada)</small>
                </span>
              </label>
              {wtErr && <div className="notice error"><AlertTriangle size={13} /> {wtErr}</div>}
              <div className="wt-actions">
                <button className="btn sm" onClick={() => setWtAsk(false)} disabled={wtBusy}>Cancelar</button>
                <button className="btn sm danger" onClick={doRemoveWt} disabled={wtBusy}>{wtBusy ? "Removendo…" : "Remover worktree"}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {repo.kind === "repo" && (
        <GithubBar
          cwd={repo.root} branch={repo.branch} ahead={repo.ahead} tituloSessao={title} issue={issue}
          arquivos={repo.files.map((f) => f.path)} busy={busy} refreshKey={refreshKey}
          isWorktree={!!wt} onSendToAgent={onSendReview}
          onAskRemoveWorktree={() => { setWtAsk(true); setWtErr(""); }}
        />
      )}

      {repo.kind === "none" ? (
        <div className="changes-empty">Essa pasta não é um repositório git.</div>
      ) : repo.files.length === 0 ? (
        <div className="changes-empty"><Check size={18} /> Nada alterado desde o último commit.</div>
      ) : (
        <>
          <div className="changes-sum">
            <input type="checkbox" className="cfile-marca" title="Marcar todos" checked={nMarcados === repo.files.length}
              onChange={(e) => setFora(e.target.checked ? new Set() : new Set(repo.files.map((f) => f.path)))} />
            {repo.files.length} {repo.files.length === 1 ? "arquivo" : "arquivos"}
            {total.add > 0 && <span className="diff2-add">+{total.add}</span>}
            {total.del > 0 && <span className="diff2-del">−{total.del}</span>}
            <span className="grow" />
            <span className="faint">clique numa linha para comentar</span>
          </div>
          <div className="changes-list">
            {repo.files.map((f) => {
              const p = open[f.path];
              const name = f.path.split("/").pop();
              const dir = f.path.slice(0, f.path.length - (name?.length ?? 0));
              const count = noteList.filter((n) => n.path === `${repo.root}/${f.path}`).length;
              return (
                <div key={f.path} className="cfile">
                  <div className="cfile-linha">
                  <input type="checkbox" className="cfile-marca" title="Entra no commit" checked={!fora.has(f.path)} onChange={(e) => marcar(f.path, e.target.checked)} />
                  <button className="cfile-row" onClick={() => toggle(f)} title={f.from ? `${f.from} → ${f.path}` : f.path}>
                    {p ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <span className={`cstat s-${STATUS_LABEL[f.status]}`} title={STATUS_TITLE[f.status]}>{STATUS_LABEL[f.status]}</span>
                    <span className="cfile-name">{name}</span>
                    <span className="cfile-dir">{dir}</span>
                    <span className="grow" />
                    {count > 0 && <span className="cnote-count"><MessageSquare size={11} /> {count}</span>}
                    {f.added > 0 && <span className="diff2-add">+{f.added}</span>}
                    {f.removed > 0 && <span className="diff2-del">−{f.removed}</span>}
                  </button>
                  </div>
                  {p === "loading" && <div className="cfile-loading">Carregando diff…</div>}
                  {p && p !== "loading" && (
                    p.hunks.length === 0 ? <div className="cfile-loading">Sem diff de texto (arquivo binário ou apagado).</div> : (
                      <DiffView
                        patch={p} bare full
                        onLine={(r) => startNote(p.path, r)}
                        after={(r) => {
                          const k = keyOf(p.path, r);
                          if (editing === k) {
                            return (
                              <div className="note-edit">
                                <textarea
                                  autoFocus value={draft} placeholder="O que o agente deve mudar aqui?"
                                  onChange={(e) => setDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) saveNote(p.path, r);
                                    if (e.key === "Escape") setEditing(null);
                                  }}
                                />
                                <div className="note-actions">
                                  <span className="faint">Ctrl+Enter salva · Esc {modo === "cima" ? "sai do campo" : "cancela"}</span>
                                  <span className="grow" />
                                  <button className="btn" onClick={() => setEditing(null)}>Cancelar</button>
                                  <button className="btn primary" onClick={() => saveNote(p.path, r)}>Comentar</button>
                                </div>
                              </div>
                            );
                          }
                          const n = notes[k];
                          return n ? (
                            <div className="note-view" onClick={(e) => { e.stopPropagation(); startNote(p.path, r); }}>
                              <MessageSquare size={12} /> <span>{n.text}</span>
                            </div>
                          ) : null;
                        }}
                      />
                    )
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {noteList.length > 0 && (
        <div className="review-bar">
          <span><MessageSquare size={13} /> {noteList.length} {noteList.length === 1 ? "comentário" : "comentários"}</span>
          <span className="grow" />
          <button className="btn" onClick={() => setNotes({})}>Descartar</button>
          <button className="btn primary" onClick={sendReview} disabled={busy} title={busy ? "Espere o agente terminar" : ""}>
            <Send size={13} /> Enviar ao agente
          </button>
        </div>
      )}

      {repo.kind === "repo" && repo.files.length > 0 && (
        <div className="commit-box">
          <textarea
            value={msg} placeholder="Mensagem do commit" rows={2}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) doCommit(); }}
          />
          <button className="btn primary" disabled={!msg.trim() || !nMarcados} onClick={doCommit} title="Commit dos arquivos marcados">
            <GitCommitHorizontal size={14} /> {nMarcados === repo.files.length ? "Commit de tudo" : `Commit de ${nMarcados}`}
          </button>
        </div>
      )}
      {toast && <div className={`changes-toast ${toast.ok ? "ok" : "err"}`}>{toast.text}</div>}
    </aside>
  );
}
