import { test } from "node:test";
import assert from "node:assert/strict";
import { historico, navegar } from "../src/historico-logic.ts";

const caixa = (texto: string, inicio = texto.length) => ({ texto, inicio, fim: inicio });
const hist = ["primeira", "segunda"];

test("sobe, desce e devolve o rascunho", () => {
  const a = navegar(hist, null, caixa("rasc", 0), "cima")!;
  assert.equal(a.texto, "segunda");
  const b = navegar(hist, a.pos, caixa(a.texto), "cima")!;
  assert.equal(b.texto, "primeira");
  assert.equal(navegar(hist, b.pos, caixa(b.texto), "cima"), null);
  const c = navegar(hist, b.pos, caixa(b.texto), "baixo")!;
  const d = navegar(hist, c.pos, caixa(c.texto), "baixo")!;
  assert.deepEqual(d, { texto: "rasc", pos: null });
});

test("não atrapalha o cursor", () => {
  assert.equal(navegar(hist, null, caixa("escrevendo"), "cima"), null);
  assert.equal(navegar(hist, null, caixa(""), "baixo"), null);
  assert.equal(navegar(["a\nb"], { i: 0, rascunho: "" }, caixa("a\nb"), "cima"), null);
  assert.equal(navegar(hist, { i: 1, rascunho: "" }, caixa("segunda editada"), "baixo"), null);
});

test("histórico: só mensagens da pessoa, com a fila, sem repetição seguida", () => {
  const items = [{ kind: "user", text: "a" }, { kind: "text", text: "r" }, { kind: "user", text: "a" }, { kind: "user", text: "longo", resumo: "passo" }];
  assert.deepEqual(historico(items, [{ mostrado: "b" }]), ["a", "b"]);
});
