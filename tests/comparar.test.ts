import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validar, nomeDoWorktree, estadoDe, todosPararam, ultimaResposta, lerNumstat, separarDiff, textoReferencia,
  participantesPadrao, duracao, type Participante,
} from "../src/comparar-logic.ts";

const p = (engine: any, extra: Partial<Participante> = {}): Participante => ({ id: engine, engine, model: "", ...extra });

test("validação de participantes", () => {
  assert.equal(validar("", [p("claude"), p("codex")]), "Escreva a tarefa.");
  assert.match(validar("x", [p("claude")])!, /pelo menos 2/);
  assert.match(validar("x", [p("claude"), p("codex"), p("agy"), p("opencode"), p("codex")])!, /máximo 4/);
  assert.match(validar("x", [p("claude", { espera: true }), p("codex", { espera: true })])!, /começar agora/);
  assert.equal(validar("x", [p("claude", { espera: true }), p("codex")]), null);
});

test("nome do worktree sem repetir", () => {
  const a = { ...p("codex"), id: "a" }, b = { ...p("codex"), id: "b" }, c = p("claude");
  const todos = [a, b, c];
  assert.equal(nomeDoWorktree("Adicione validação de e-mail no cadastro", "f3a9zz", c, todos), "cmp-adicione-validacao-f3a9-claude");
  assert.equal(nomeDoWorktree("x", "f3a9", a, todos), "cmp-x-f3a9-codex-1");
  assert.equal(nomeDoWorktree("x", "f3a9", b, todos), "cmp-x-f3a9-codex-2");
  assert.equal(nomeDoWorktree("!!!", "f3a9", c, [c]), "cmp-tarefa-f3a9-claude");
});

test("estado de cada participante", () => {
  const base = { status: "idle" as const, items: [] as any[] };
  assert.equal(estadoDe(p("claude", { espera: true }), undefined), "espera");
  assert.equal(estadoDe(p("claude"), undefined), "criando");
  assert.equal(estadoDe(p("claude", { cwd: "/w" }), undefined), "novo");
  assert.equal(estadoDe(p("claude", { erro: "x" }), base), "erro");
  assert.equal(estadoDe(p("claude"), { ...base, prep: { estado: "rodando" } }), "preparando");
  assert.equal(estadoDe(p("claude"), { ...base, status: "running" }), "trabalhando");
  assert.equal(estadoDe(p("claude"), { ...base, status: "waiting" }), "esperando");
  assert.equal(estadoDe(p("claude"), { ...base, items: [{ kind: "user", text: "t" }] }), "novo");
  assert.equal(estadoDe(p("claude"), { ...base, items: [{ kind: "user", text: "t" }, { kind: "text", text: "feito" }] }), "terminou");
  assert.equal(estadoDe(p("claude"), { ...base, items: [{ kind: "text", text: "a" }, { kind: "notice", tone: "error", text: "caiu" }] }), "erro");
  assert.equal(estadoDe(p("claude", { descartado: true }), base), "removido");
  assert.ok(todosPararam(["terminou", "erro", "espera", "removido"]));
  assert.ok(!todosPararam(["terminou", "trabalhando"]));
  assert.ok(!todosPararam(["espera"]));
});

test("resposta, numstat e diff", () => {
  assert.equal(ultimaResposta([{ kind: "text", text: "## Pronto\nFiz **isso**:\n```ts\nx\n```" }] as any), "Pronto Fiz isso: [código]");
  assert.equal(ultimaResposta([{ kind: "text", text: "a".repeat(400) }] as any, 10).length, 10);
  const n = lerNumstat("10\t2\tsrc/a.ts\n-\t-\timg.png\n3\t0\tsrc/{velho => novo}/b.ts\n");
  assert.deepEqual(n, { arquivos: [{ path: "src/a.ts", add: 10, del: 2 }, { path: "img.png", add: 0, del: 0 }, { path: "src/novo/b.ts", add: 3, del: 0 }], add: 13, del: 2 });
  const d = "diff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ b/x.ts\n@@ -1 +1 @@\n-a\n+b\ndiff --git a/y.ts b/y.ts\nnew file mode 100644\n";
  assert.deepEqual(separarDiff(d).map((x) => x[0]), ["x.ts", "y.ts"]);
  const t = textoReferencia("Codex", "linha\n".repeat(5), "", 3);
  assert.match(t, /Veja como o Codex resolveu/);
  assert.match(t, /```diff\nlinha\nlinha\nlinha\n```/);
  assert.match(t, /cortado: 3 linhas/);
  assert.match(textoReferencia("Claude", "x", "Use o nome de função dele"), /^Use o nome de função dele/);
});

test("participantes padrão e etapas", () => {
  const ps = participantesPadrao(["codex", "claude", "opencode", "agy"], { claude: "opus" }, true);
  assert.deepEqual(ps.map((x) => [x.engine, !!x.espera]), [["claude", true], ["codex", false], ["opencode", false]]);
  assert.equal(ps[0].model, "opus");
  assert.ok(participantesPadrao(["claude", "codex"], {}, true).every((x) => !x.espera), "com 2, ninguém espera");
  assert.equal(duracao(5000), "5s");
  assert.equal(duracao(125000), "2min 5s");
  assert.equal(duracao(3725000), "1h 2min");
});

test("título da comparação vindo de issue", async () => {
  const { tituloDaComparacao } = await import("../src/comparar-logic.ts");
  assert.equal(tituloDaComparacao({ tarefa: "Resolva a issue #12: X\nLink: u", issue: { numero: 12, titulo: "X" } }), "#12 X");
  assert.equal(tituloDaComparacao({ tarefa: "faça algo" }), "faça algo");
});
