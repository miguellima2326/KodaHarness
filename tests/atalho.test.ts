import { test } from "node:test";
import assert from "node:assert/strict";
import { opcoesDoPedido, teclaDoCartao } from "../src/atalho-logic.ts";

test("número só com o cartão visto e sem estar digitando", () => {
  assert.equal(teclaDoCartao({ key: "1" }, "caixa-vazia", 1000), 1);
  assert.equal(teclaDoCartao({ key: "3" }, "livre", 1000), 3);
  assert.equal(teclaDoCartao({ key: "1" }, "digitando", 1000), null);
  assert.equal(teclaDoCartao({ key: "1" }, "livre", 100), null);
  assert.equal(teclaDoCartao({ key: "1", repeat: true }, "livre", 1000), null);
  assert.equal(teclaDoCartao({ key: "1", ctrlKey: true }, "livre", 1000), null);
  assert.equal(teclaDoCartao({ key: "a" }, "livre", 1000), null);
});

test("ordem das opções como no Claude Code", () => {
  assert.deepEqual(opcoesDoPedido(true), ["allow", "always", "deny"]);
  assert.deepEqual(opcoesDoPedido(false), ["allow", "deny"]);
});
