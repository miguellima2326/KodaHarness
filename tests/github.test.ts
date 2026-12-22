import { test } from "node:test";
import assert from "node:assert/strict";
import {
  situacaoDoPr, situacaoDaVerificacao, jobDoLink, resumoDasVerificacoes, precisaBranchNova, slug,
  nomeDeBranch, destinoSugerido, textoSugerido, linkDaSaida, limparLog, mensagemDeFalha,
  type Verificacao,
} from "../src/github-logic.ts";

const v = (situacao: Verificacao["situacao"]): Verificacao => ({ nome: "x", situacao, link: "", job: null });

test("situação do PR", () => {
  assert.equal(situacaoDoPr("OPEN", false), "aberto");
  assert.equal(situacaoDoPr("OPEN", true), "rascunho");
  assert.equal(situacaoDoPr("MERGED", false), "aceito");
  assert.equal(situacaoDoPr("CLOSED", false), "fechado");
});

test("situação de cada verificação vem do bucket", () => {
  assert.equal(situacaoDaVerificacao("pass"), "passou");
  assert.equal(situacaoDaVerificacao("fail"), "falhou");
  assert.equal(situacaoDaVerificacao("pending"), "rodando");
  assert.equal(situacaoDaVerificacao("skipping"), "ignorada");
  assert.equal(situacaoDaVerificacao("cancel"), "cancelada");
});

test("job extraído do link", () => {
  assert.equal(jobDoLink("https://github.com/a/b/actions/runs/50949803489/job/157287050697"), 157287050697);
  assert.equal(jobDoLink("https://github.com/a/b/pull/3"), null);
});

test("resumo: falhou > rodando > passou > sem verificações", () => {
  assert.equal(resumoDasVerificacoes([v("passou"), v("rodando"), v("falhou")]), "falhou");
  assert.equal(resumoDasVerificacoes([v("passou"), v("rodando")]), "rodando");
  assert.equal(resumoDasVerificacoes([v("passou"), v("ignorada")]), "passou");
  assert.equal(resumoDasVerificacoes([v("ignorada")]), "sem-verificacoes");
  assert.equal(resumoDasVerificacoes([]), "sem-verificacoes");
});

test("branch nova só a partir de branches protegidas", () => {
  assert.equal(precisaBranchNova("main", "main"), true);
  assert.equal(precisaBranchNova("devel", "main"), true);
  assert.equal(precisaBranchNova("trunk", "trunk"), true);
  assert.equal(precisaBranchNova("koda/validacao-email", "main"), false);
  assert.equal(precisaBranchNova("HEAD", "main"), true);
});

test("nome de branch sem acentos e sem colisão", () => {
  assert.equal(slug("Validação de E-mail no cadastro!"), "validacao-de-e-mail-no-cadastro");
  assert.equal(slug("   "), "sessao");
  assert.ok(slug("a".repeat(80)).length <= 40);
  assert.equal(nomeDeBranch("Validação", []), "koda/validacao");
  assert.equal(nomeDeBranch("Validação", ["koda/validacao", "koda/validacao-2"]), "koda/validacao-3");
});

test("destino sugerido", () => {
  assert.equal(destinoSugerido("feature-x", ["main", "devel", "feature-x"], "main"), "feature-x");
  assert.equal(destinoSugerido("apagada", ["main", "devel"], "main"), "devel");
  assert.equal(destinoSugerido(null, ["main"], "main"), "main");
});

test("texto sugerido do PR", () => {
  const t = textoSugerido("Validação de e-mail", ["src/a.ts", "src/b.ts"]);
  assert.equal(t.titulo, "Validação de e-mail");
  assert.match(t.descricao, /- `src\/a\.ts`\n- `src\/b\.ts`/);
  assert.equal(textoSugerido("Nova sessão", ["README.md"]).titulo, "Altera README.md");
  const muitos = textoSugerido("x", Array.from({ length: 35 }, (_, i) => `f${i}`));
  assert.match(muitos.descricao, /e mais 5/);
  assert.doesNotMatch(t.descricao + t.titulo, /Co-Authored-By|Claude/i);
});

test("link do PR na saída do gh pr create", () => {
  const saida = "Warning: 1 uncommitted change\n\nCreating pull request for koda/x into devel\n\nhttps://github.com/a/b/pull/11\n";
  assert.equal(linkDaSaida(saida), "https://github.com/a/b/pull/11");
  assert.equal(linkDaSaida("erro"), null);
});

test("log da falha: tira prefixos e cores, guarda o passo, limita a 150 linhas", () => {
  const linhas = Array.from({ length: 200 }, (_, i) =>
    `Instalador Windows\tRun tauri build\t2026-12-22T01:02:03.4567890Z \u001b[31merro ${i}\u001b[0m`);
  const r = limparLog(linhas.join("\r\n"));
  assert.equal(r.passo, "Run tauri build");
  const out = r.linhas.split("\n");
  assert.equal(out.length, 150);
  assert.equal(out[0], "erro 50");
  assert.equal(out[149], "erro 199");
  assert.doesNotMatch(r.linhas, /\u001b|2026-12-22T/);
});

test("mensagem de falha para o agente", () => {
  const m = mensagemDeFalha({ verificacao: "Tipos e Rust", passo: "pnpm build", linhas: "TS2322: erro" });
  assert.match(m, /\*\*Tipos e Rust\*\*/);
  assert.match(m, /"pnpm build"/);
  assert.match(m, /```text\nTS2322: erro\n```/);
});
