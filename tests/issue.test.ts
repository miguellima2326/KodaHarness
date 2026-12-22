import { test } from "node:test";
import assert from "node:assert/strict";
import { lerIssues, lerIssue, nomeDaIssue, tituloDaSessao, mensagemDaIssue, comCloses, filtrar } from "../src/issue-logic.ts";

const lista = JSON.stringify([
  { number: 12, title: "Validar e-mail no cadastro", url: "https://github.com/o/r/issues/12", labels: [{ name: "bug" }], assignees: [{ login: "eu" }], comments: [{}, {}], updatedAt: "2026-12-20T10:00:00Z" },
  { number: 7, title: "Tela de login lenta", url: "u7", labels: [], assignees: [], comments: 0 },
  { title: "sem número" },
]);

test("lista e filtro", () => {
  const l = lerIssues(lista);
  assert.equal(l.length, 2);
  assert.equal(l[0].comments, 2);
  assert.deepEqual(lerIssues("erro"), []);
  assert.deepEqual(filtrar(l, "#7").map((i) => i.number), [7]);
  assert.deepEqual(filtrar(l, "e-mail").map((i) => i.number), [12]);
  assert.deepEqual(filtrar(l, "BUG").map((i) => i.number), [12]);
  assert.equal(filtrar(l, "  ").length, 2);
});

test("nomes", () => {
  assert.equal(nomeDaIssue(12, "Validar e-mail no cadastro"), "12-validar-e-mail-no-cadastro");
  assert.equal(nomeDaIssue(1234, "Ação: migrar a configuração antiga do servidor de produção"), "1234-acao-migrar-a-configuracao-antiga");
  assert.equal(nomeDaIssue(5, "!!!"), "5");
  assert.equal(tituloDaSessao(12, "Validar e-mail"), "#12 Validar e-mail");
});

test("mensagem para o agente", () => {
  const i = lerIssue(JSON.stringify({
    number: 12, title: "Validar e-mail", url: "https://x/12", body: "Hoje aceita `a@b`.\r\nPrecisa recusar.",
    labels: [{ name: "bug" }, { name: "cadastro" }],
    comments: [{ author: { login: "ana" }, body: "antigo" }, { author: { login: "bia" }, body: "Use a mesma regra do backend." }, { body: "" }],
  }))!;
  const m = mensagemDaIssue(i, 6000, 1);
  assert.match(m, /^Resolva a issue #12: Validar e-mail\nLink: https:\/\/x\/12\nRótulos: bug, cadastro/);
  assert.match(m, /Descrição:\n\nHoje aceita `a@b`.\nPrecisa recusar./);
  assert.match(m, /Comentários \(os 1 mais recentes de 3\):\n\n@bia: Use a mesma regra/);
  assert.doesNotMatch(m, /antigo/);
  const longa = mensagemDaIssue({ ...i, body: "x".repeat(50), comments: [] }, 10);
  assert.match(longa, /Descrição cortada; veja o resto em https:\/\/x\/12/);
  assert.match(mensagemDaIssue({ ...i, body: "", comments: [] }), /Descrição: \(vazia\)/);
  assert.equal(lerIssue("{}"), null);
});

test("Closes no PR", () => {
  assert.equal(comCloses("Arquivos alterados:\n\n- `a`\n", 12), "Closes #12\n\nArquivos alterados:\n\n- `a`\n");
  assert.equal(comCloses("Fixes #12 e mais", 12), "Fixes #12 e mais");
  assert.equal(comCloses("closes #123", 12), "Closes #12\n\ncloses #123\n");
  assert.equal(comCloses("", 3), "Closes #3\n");
});
