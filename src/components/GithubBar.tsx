import { useCallback, useEffect, useRef, useState } from "react";
import { GitPullRequest, CircleCheck, CircleX, CircleDot, Circle, ExternalLink, Send, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { abrirNoNavegador, ghEstado, logDaFalha, prDaBranch, verificacoes } from "../github";
import { mensagemDeFalha, precisaBranchNova, resumoDasVerificacoes, type GhEstado, type PrDaSessao, type Resumo, type Verificacao } from "../github-logic";
import { OpenPrDialog } from "./OpenPrDialog";
import type { IssueVinculada } from "../issue-logic";

const SITUACAO: Record<PrDaSessao["situacao"], string> = { rascunho: "rascunho", aberto: "aberto", aceito: "aceito", fechado: "fechado" };
const RESUMO: Record<Resumo, { txt: string; Icon: typeof Circle; cls: string }> = {
  passou: { txt: "esteira passou", Icon: CircleCheck, cls: "ok" },
  falhou: { txt: "esteira falhou", Icon: CircleX, cls: "err" },
  rodando: { txt: "esteira rodando", Icon: CircleDot, cls: "run" },
  "sem-verificacoes": { txt: "sem verificações", Icon: Circle, cls: "" },
};
const IS_WIN = navigator.userAgent.includes("Windows");

/**
 * Faixa do GitHub no painel de alterações: PR da branch, esteira, "Abrir PR" e
 * "Enviar falha ao agente". Só consulta o GitHub enquanto o painel está aberto.
 */
export function GithubBar({ cwd, branch, arquivos, ahead, tituloSessao, issue, busy, refreshKey, isWorktree, onSendToAgent, onAskRemoveWorktree }: {
  cwd: string;
  branch: string;
  arquivos: string[];
  ahead: number;
  tituloSessao: string;
  issue?: IssueVinculada;
  busy: boolean;
  refreshKey: string;
  isWorktree: boolean;
  onSendToAgent: (text: string) => void;
  onAskRemoveWorktree: () => void;
}) {
  const [estado, setEstado] = useState<GhEstado | null>(null);
  const [pr, setPr] = useState<PrDaSessao | null>(null);
  const [checks, setChecks] = useState<Verificacao[]>([]);
  const [verLista, setVerLista] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [enviandoFalha, setEnviandoFalha] = useState<string | null>(null);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  useEffect(() => {
    setEstado(null);
    ghEstado(cwd).then((e) => vivo.current && setEstado(e)).catch(() => vivo.current && setEstado({ tipo: "sem-github" }));
  }, [cwd]);

  const atualizar = useCallback(async () => {
    if (estado?.tipo !== "ok" || !branch || branch === "HEAD") return;
    const p = await prDaBranch(cwd, branch).catch(() => null);
    if (!vivo.current) return;
    setPr(p);
    setChecks(p ? await verificacoes(cwd, p.numero).catch(() => []) : []);
  }, [cwd, branch, estado]);

  useEffect(() => { atualizar(); }, [atualizar, refreshKey]);

  const resumo = resumoDasVerificacoes(checks);
  // 30 s com a esteira rodando, 60 s nos outros casos (FR-010)
  useEffect(() => {
    if (estado?.tipo !== "ok") return;
    const ms = resumo === "rodando" ? 30_000 : 60_000;
    const t = setInterval(() => { if (document.visibilityState === "visible") atualizar(); }, ms);
    return () => clearInterval(t);
  }, [estado, resumo, atualizar]);

  if (!estado || estado.tipo === "sem-github") return null;

  if (estado.tipo === "sem-gh" || estado.tipo === "sem-login") {
    const cmd = estado.tipo === "sem-gh"
      ? (IS_WIN ? "winget install --id GitHub.cli" : "veja cli.github.com")
      : "gh auth login";
    return (
      <div className="gh-bar muted">
        <GitPullRequest size={14} />
        <span>
          {estado.tipo === "sem-gh" ? "Para abrir PRs daqui, instale a CLI do GitHub" : "Para abrir PRs daqui, entre no GitHub pela CLI"}
          : <code>{cmd}</code> (no terminal da sessão).
        </span>
      </div>
    );
  }

  const repo = estado.repo;
  const aberto = pr && (pr.situacao === "aberto" || pr.situacao === "rascunho");
  const nadaParaEnviar = arquivos.length === 0 && (precisaBranchNova(branch, repo.branchPadrao) || (aberto && ahead === 0) || (!aberto && pr?.situacao === "aceito" && ahead === 0));
  const motivo = busy ? "Espere o agente terminar" : nadaParaEnviar ? "Nada para enviar" : aberto ? "Envia os commits novos para o PR aberto" : "Commit, envio e PR para a branch de destino";
  const falhas = checks.filter((c) => c.situacao === "falhou");
  const R = RESUMO[resumo];

  const enviarFalha = async (v: Verificacao) => {
    setEnviandoFalha(v.nome);
    const f = await logDaFalha(cwd, v).catch(() => ({ verificacao: v.nome, passo: "", linhas: "(não consegui ler o log)" }));
    setEnviandoFalha(null);
    onSendToAgent(mensagemDeFalha(f));
  };

  return (
    <div className="gh-bar">
      <div className="gh-row">
        {issue && (
          <button className="gh-pr gh-issue" onClick={() => abrirNoNavegador(issue.url)} title={`Issue #${issue.numero}: ${issue.titulo}`}>
            <CircleDot size={13} /> #{issue.numero} <ExternalLink size={11} />
          </button>
        )}
        {pr ? (
          <>
            <button className="gh-pr" onClick={() => abrirNoNavegador(pr.url)} title={`${pr.titulo}\n${pr.origem} → ${pr.destino}`}>
              <GitPullRequest size={14} /> PR #{pr.numero} <span className={`gh-sit s-${pr.situacao}`}>{SITUACAO[pr.situacao]}</span>
              <ExternalLink size={11} />
            </button>
            {checks.length > 0 && (
              <button className={`gh-ci ${R.cls}`} onClick={() => setVerLista(!verLista)} title="Ver verificações">
                <R.Icon size={13} /> {R.txt}
                {verLista ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
            )}
          </>
        ) : (
          <span className="faint"><GitPullRequest size={14} /> Sem PR para <code>{branch}</code></span>
        )}
        <span className="grow" />
        {pr?.situacao === "aceito" && isWorktree && (
          <button className="btn sm" onClick={onAskRemoveWorktree} title="O PR foi aceito; o worktree pode ir embora"><Trash2 size={13} /> Remover worktree</button>
        )}
        <button className="btn sm primary" onClick={() => setDialog(true)} disabled={busy || !!nadaParaEnviar} title={motivo}>
          <GitPullRequest size={13} /> {aberto ? "Atualizar PR" : "Abrir PR"}
        </button>
      </div>

      {(verLista || falhas.length > 0) && checks.length > 0 && (
        <ul className="gh-checks">
          {(verLista ? checks : falhas).map((c) => {
            const r = c.situacao === "passou" ? RESUMO.passou : c.situacao === "falhou" ? RESUMO.falhou : c.situacao === "rodando" ? RESUMO.rodando : RESUMO["sem-verificacoes"];
            return (
              <li key={c.nome + c.link} className={r.cls}>
                <r.Icon size={12} />
                <button className="gh-check-name" onClick={() => c.link && abrirNoNavegador(c.link)}>{c.nome}</button>
                <span className="grow" />
                {c.situacao === "falhou" && (
                  <button className="btn sm" disabled={busy || !!enviandoFalha} onClick={() => enviarFalha(c)} title={busy ? "Espere o agente terminar" : "Manda o log do erro para o agente corrigir"}>
                    <Send size={12} /> {enviandoFalha === c.nome ? "Lendo log…" : "Enviar falha ao agente"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {dialog && (
        <OpenPrDialog
          cwd={cwd} repo={repo.nomeComDono} branchPadrao={repo.branchPadrao}
          tituloSessao={tituloSessao} arquivos={arquivos} issue={issue}
          onClose={() => { setDialog(false); atualizar(); }}
          onDone={() => atualizar()}
        />
      )}
    </div>
  );
}
