import { test } from "node:test";
import assert from "node:assert/strict";
import { motivoDoErro } from "../src/erro-acp-logic.ts";

test("tira o motivo de dentro do Internal error", () => {
  const cru = JSON.stringify({ type: "error", error: { message: "The 'x' model is not supported when using Codex with a ChatGPT account." } });
  assert.match(motivoDoErro({ message: "Internal error", data: { message: cru } }), /^The 'x' model.*\nEscolha outro modelo/s);
  assert.equal(motivoDoErro({ message: "Internal error", data: { message: "sem rede" } }), "sem rede");
  assert.equal(motivoDoErro({ message: "Method not found" }), "Method not found");
});
