import { test } from "node:test";
import assert from "node:assert/strict";
import { acaoAtual, agrupar, resumoDasAcoes } from "../src/acoes-logic.ts";

const t = (id: string, name: string, input: object = {}, extra: object = {}) => ({ kind: "tool" as const, id, name, input, result: "ok", ...extra });
const texto = { kind: "text" as const, text: "oi" };

test("ações seguidas viram um grupo; uma sozinha continua como antes", () => {
  const b = agrupar([texto, t("1", "Read"), { kind: "thinking", text: "hm" }, t("2", "Bash"), texto, t("3", "Read"), texto]);
  assert.deepEqual(b.map((x) => [x.tipo, x.i]), [["item", 0], ["grupo", 1], ["item", 4], ["item", 5], ["item", 6]]);
});

test("pedido de permissão fica à vista, fora do grupo", () => {
  const perm = { kind: "permission" as const, requestId: "p", toolName: "Bash", input: {}, canAlways: false };
  assert.deepEqual(agrupar([t("1", "Read"), t("2", "Read"), perm]).map((x) => x.tipo), ["grupo", "item"]);
});

test("resumo conta por tipo e marca erros; a atual é a sem resultado", () => {
  const itens = [t("1", "Edit", { file_path: "a.ts" }), t("2", "Edit", { file_path: "a.ts" }), t("3", "Bash", { command: "npm test" }, { isError: true }), t("4", "Read"), t("5", "Grep"), t("6", "Bash", { command: "ls" }, { result: undefined })];
  assert.deepEqual(resumoDasAcoes(itens), { total: 6, erros: 1, texto: "1 arquivo editado · 2 comandos · 1 leitura · 1 busca" });
  assert.equal(acaoAtual(itens)?.id, "6");
});
