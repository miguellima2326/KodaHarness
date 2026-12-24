import { test } from "node:test";
import assert from "node:assert/strict";
import { conversaDoCelular, listaDoCelular, semTravas, validar, MAX_DETALHE, type SessaoCel } from "../src/celular-logic.ts";

const sessao = (extra: Partial<SessaoCel> = {}): SessaoCel => ({
  localId: "a", title: "t", engine: "claude", cwd: "/p/app", status: "idle", live: false, updatedMs: 1, items: [], streaming: "", ...extra,
});
const perm = (id: string, input: any, toolName = "Bash") => ({ kind: "permission" as const, requestId: id, toolName, input, canAlways: true });

test("lista como no PC: ativas à parte, projetos com worktrees juntos, antigas de fora", () => {
  const dia = 86_400_000;
  const l = listaDoCelular(
    [sessao({ updatedMs: 9 * dia }), sessao({ localId: "w", cwd: "/p/app.worktrees/x", updatedMs: 8 * dia }), sessao({ localId: "b", status: "running" }), sessao({ localId: "v", cwd: "/p/velho", updatedMs: 1 })],
    { agora: 10 * dia, dias: 7, fixados: [], escondidos: [] },
    { agente: () => "Claude", bloqueada: () => false },
  );
  assert.deepEqual(l.ativas.map((x) => x.id), ["b"]);
  assert.deepEqual(l.projetos.map((p) => [p.nome, p.sessoes.map((s) => [s.id, s.worktree])]), [["app", [["a", false], ["w", true]]]]);
  assert.equal(l.antigas, 1);
});

test("conversa: sem raciocínio; pedido com o comando inteiro", () => {
  const s = sessao({ items: [{ kind: "thinking", text: "x" }, { kind: "user", text: "oi" }, perm("1", { command: "ls" })], streaming: "indo" });
  const { itens } = conversaDoCelular(s, "/p/app");
  assert.deepEqual(itens.map((i) => i.tipo), ["user", "pedido", "text"]);
  assert.equal((itens[1] as any).detalhe, "ls");
});

test("Sem travas: só interromper", () => {
  assert.ok(semTravas("bypassPermissions", []));
  assert.ok(semTravas("x", [{ id: "x", tone: "danger" }]));
  assert.ok(!semTravas("default", [{ id: "default" }]));
  assert.ok("erro" in validar({ tipo: "enviar", texto: "oi" }, sessao(), true, ""));
  assert.ok("ok" in validar({ tipo: "interromper" }, sessao(), true, ""));
});

test("responder: nunca 'sempre', nem duas vezes, nem o que não dá para ver", () => {
  const s = sessao({ items: [perm("1", { command: "ls" }), { ...perm("2", {}), resolved: "allow" }, perm("3", { command: "x".repeat(MAX_DETALHE + 1) })] });
  const r = (pedido: string, escolha: string) => validar({ tipo: "responder", pedido, escolha }, s, false, "");
  assert.ok("ok" in r("1", "allow"));
  assert.ok("erro" in r("1", "always"));
  assert.ok("erro" in r("2", "allow"));
  assert.ok("erro" in r("3", "allow"));
  assert.ok("ok" in r("3", "deny"));
});

test("modelo só da lista e com o agente parado; fila", () => {
  const modelos = [{ id: "opus", label: "Opus" }];
  const s = sessao({ fila: [{ id: "f", mostrado: "depois" }] });
  assert.deepEqual(conversaDoCelular(s, "", modelos).fila, [{ id: "f", texto: "depois" }]);
  assert.ok("ok" in validar({ tipo: "modelo", valor: "opus" }, s, false, "", modelos));
  assert.ok("erro" in validar({ tipo: "modelo", valor: "outro" }, s, false, "", modelos));
  assert.ok("erro" in validar({ tipo: "modelo", valor: "opus" }, sessao({ status: "running" }), false, "", modelos));
  assert.ok("erro" in validar({ tipo: "modelo", valor: "opus" }, s, true, "", modelos));
  assert.ok("ok" in validar({ tipo: "tirar_fila", msg: "f" }, s, false, ""));
  assert.ok("erro" in validar({ tipo: "tirar_fila", msg: "x" }, s, false, ""));
});

test("perguntas: exige todas as respostas", () => {
  const s = sessao({ items: [perm("q", { questions: [{ question: "Qual?", options: [{ label: "A" }] }] }, "AskUserQuestion")] });
  const c = { tipo: "responder", pedido: "q", escolha: "allow" };
  assert.ok("erro" in validar(c, s, false, ""));
  assert.deepEqual(validar({ ...c, respostas: { "Qual?": "A", extra: "y" } }, s, false, ""), { ok: { ...c, respostas: { "Qual?": "A" } } });
});
