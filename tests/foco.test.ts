import { test } from "node:test";
import assert from "node:assert/strict";
import { vaiParaACaixa } from "../src/foco-logic.ts";

const solto = { campo: false, cartao: false };

test("letra, acento, AltGr e colar vão para a caixa", () => {
  assert.ok(vaiParaACaixa({ key: "a" }, solto));
  assert.ok(vaiParaACaixa({ key: "A", shiftKey: true }, solto));
  assert.ok(vaiParaACaixa({ key: "ç" }, solto));
  assert.ok(vaiParaACaixa({ key: "Dead" }, solto));
  assert.ok(vaiParaACaixa({ key: "/" }, solto));
  assert.ok(vaiParaACaixa({ key: "€", ctrlKey: true, altKey: true, altGr: true }, solto));
  assert.ok(vaiParaACaixa({ key: "v", ctrlKey: true }, solto));
});

test("atalhos, navegação e campos ficam como estão", () => {
  for (const key of ["Enter", "Tab", "Escape", "ArrowDown", "PageUp", "Shift", " "]) assert.ok(!vaiParaACaixa({ key }, solto), key);
  assert.ok(!vaiParaACaixa({ key: "c", ctrlKey: true }, solto));
  assert.ok(!vaiParaACaixa({ key: "a", altKey: true }, solto));
  assert.ok(!vaiParaACaixa({ key: "V", ctrlKey: true, shiftKey: true }, solto));
  assert.ok(!vaiParaACaixa({ key: "a" }, { campo: true, cartao: false }));
});

test("com pedido aberto, os números respondem ao pedido", () => {
  assert.ok(!vaiParaACaixa({ key: "1" }, { campo: false, cartao: true }));
  assert.ok(vaiParaACaixa({ key: "s" }, { campo: false, cartao: true }));
  assert.ok(vaiParaACaixa({ key: "1" }, solto));
});
