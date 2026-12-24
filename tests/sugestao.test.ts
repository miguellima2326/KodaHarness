import { test } from "node:test";
import assert from "node:assert/strict";
import { comSugestao, sugestaoVisivel } from "../src/sugestao-logic.ts";

const livre = { status: "idle" } as { status: string; sugestao?: string };

test("guarda a sugestão só com o agente livre", () => {
  assert.equal(comSugestao(livre, " roda os testes ").sugestao, "roda os testes");
  assert.equal(comSugestao({ ...livre, status: "running" }, "x").sugestao, undefined);
  assert.equal(comSugestao(livre, "  ").sugestao, undefined);
  assert.equal(comSugestao(livre, undefined).sugestao, undefined);
});

test("mostra só com a caixa vazia e o agente livre", () => {
  const s = { status: "idle", sugestao: "ok" };
  assert.equal(sugestaoVisivel(s, true), "ok");
  assert.equal(sugestaoVisivel(s, false), undefined);
  assert.equal(sugestaoVisivel({ ...s, status: "running" }, true), undefined);
});
