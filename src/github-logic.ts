/**
 * Lógica pura da integração com o GitHub (sem chamar processos), testada com `node --test`.
 * Tipos e regras: specs/001-github-no-koda/data-model.md
 * Este arquivo não pode importar nada: os testes rodam direto no Node.
 */

export type GhEstado =
  | { tipo: "sem-gh" }
  | { tipo: "sem-login" }
  | { tipo: "sem-github" }
  | { tipo: "ok"; repo: { nomeComDono: string; branchPadrao: string } };

export type SituacaoPr = "rascunho" | "aberto" | "aceito" | "fechado";
export type PrDaSessao = { numero: number; titulo: string; url: string; situacao: SituacaoPr; origem: string; destino: string };

export type SituacaoVerificacao = "passou" | "falhou" | "rodando" | "ignorada" | "cancelada";
export type Verificacao = { nome: string; situacao: SituacaoVerificacao; link: string; job: number | null };
export type Resumo = "passou" | "falhou" | "rodando" | "sem-verificacoes";

export type FalhaDaEsteira = { verificacao: string; passo: string; linhas: string };
export type PedidoDePr = { titulo: string; descricao: string; destino: string; branchNova: string | null };

/** PrDaSessao.situacao a partir do `state`/`isDraft` do gh. */
export function situacaoDoPr(state: string, isDraft: boolean): SituacaoPr {
  const s = state.toUpperCase();
  if (s === "MERGED") return "aceito";
  if (s === "CLOSED") return "fechado";
  return isDraft ? "rascunho" : "aberto";
}

/** Verificacao.situacao a partir do `bucket` do `gh pr checks`. */
export function situacaoDaVerificacao(bucket: string): SituacaoVerificacao {
  switch (bucket) {
    case "pass": return "passou";
    case "fail": return "falhou";
    case "skipping": return "ignorada";
    case "cancel": return "cancelada";
    default: return "rodando";
  }
}

/** Verificacao.job: o id do job no link `.../actions/runs/<run>/job/<job>`. */
export function jobDoLink(link: string): number | null {
  const m = /\/actions\/runs\/\d+\/job\/(\d+)/.exec(link);
  return m ? Number(m[1]) : null;
}

/** Resumo do PR: falhou > rodando > passou > sem verificações. */
export function resumoDasVerificacoes(vs: Verificacao[]): Resumo {
  if (vs.some((v) => v.situacao === "falhou")) return "falhou";
  if (vs.some((v) => v.situacao === "rodando")) return "rodando";
  if (vs.some((v) => v.situacao === "passou")) return "passou";
  return "sem-verificacoes";
}

const PROTEGIDAS = ["main", "master", "devel"];

/** Precisa criar branch nova? Sim se a atual é a padrão do repositório ou main/master/devel. */
export function precisaBranchNova(atual: string, padrao: string): boolean {
  return atual === padrao || PROTEGIDAS.includes(atual) || atual === "HEAD" || atual === "";
}

/** "Validação de e-mail!" → "validacao-de-e-mail" (até 40 caracteres). */
export function slug(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "") || "sessao";
}

/** PedidoDePr.branchNova: `koda/<nome>`, com -2, -3… se já existir (local ou remota). */
export function nomeDeBranch(titulo: string, existentes: Iterable<string>): string {
  const ja = new Set(existentes);
  const base = `koda/${slug(titulo)}`;
  if (!ja.has(base)) return base;
  for (let i = 2; ; i++) if (!ja.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** PedidoDePr.destino: preferência salva → devel → branch padrão. */
export function destinoSugerido(pref: string | null, remotas: string[], padrao: string): string {
  if (pref && remotas.includes(pref)) return pref;
  if (remotas.includes("devel")) return "devel";
  return padrao;
}

/** PedidoDePr.titulo e PedidoDePr.descricao sugeridos. */
export function textoSugerido(tituloSessao: string, arquivos: string[]): { titulo: string; descricao: string } {
  const t = tituloSessao.trim();
  const titulo = !t || t === "Nova sessão" ? (arquivos.length === 1 ? `Altera ${arquivos[0]}` : "Alterações") : t.slice(0, 72);
  const lista = arquivos.slice(0, 30).map((a) => `- \`${a}\``).join("\n");
  const resto = arquivos.length > 30 ? `\n- … e mais ${arquivos.length - 30}` : "";
  const descricao = arquivos.length ? `Arquivos alterados:\n\n${lista}${resto}\n` : "";
  return { titulo, descricao };
}

/** A URL do PR na saída do `gh pr create` (vem por último, depois de eventuais avisos). */
export function linkDaSaida(stdout: string): string | null {
  const urls = stdout.match(/https:\/\/\S+\/pull\/\d+/g);
  return urls ? urls[urls.length - 1] : null;
}

const MAX_LINHAS = 150;

/**
 * FalhaDaEsteira.passo e .linhas a partir de `gh run view --job N --log-failed`.
 * Cada linha vem como "<job>\t<passo>\t<data ISO> <texto>".
 */
export function limparLog(texto: string): { passo: string; linhas: string } {
  const ansi = /\u001b\[[0-9;]*[A-Za-z]/g;
  let passo = "";
  const out: string[] = [];
  for (const bruta of texto.replace(/\r/g, "").split("\n")) {
    if (!bruta.trim()) continue;
    const partes = bruta.split("\t");
    let linha = bruta;
    if (partes.length >= 3) {
      if (!passo) passo = partes[1].trim();
      linha = partes.slice(2).join("\t").replace(/^﻿?\d{4}-\d{2}-\d{2}T[\d:.]+Z ?/, "");
    }
    out.push(linha.replace(ansi, ""));
  }
  return { passo, linhas: out.slice(-MAX_LINHAS).join("\n") };
}

/** Mensagem enviada ao agente pedindo a correção. */
export function mensagemDeFalha(f: FalhaDaEsteira): string {
  return [
    `A verificação **${f.verificacao}** falhou na esteira${f.passo ? `, no passo "${f.passo}"` : ""}.`,
    "Leia o log abaixo, encontre a causa e corrija. Se não for algo do código (ex.: problema de rede), me diga.",
    "",
    "```text",
    f.linhas || "(log vazio)",
    "```",
  ].join("\n");
}
