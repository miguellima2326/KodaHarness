import { test } from "node:test";
import assert from "node:assert/strict";
import { lerPerguntas, montarRespostas, escolher, comOutro, faltam, respondeNoClique, respostaDe } from "../src/pergunta-logic.ts";

// O que o Claude mandou no teste ao vivo.
const input = { questions: [
  { question: "Qual cor?", header: "Cor", options: [{ label: "Azul", description: "Cor azul" }, { label: "Verde", description: "Cor verde" }], multiSelect: false },
  { question: "Quais frutas?", header: "Frutas", options: [{ label: "Maçã" }, { label: "Uva" }, { label: "Pera" }], multiSelect: true },
] };

test("lê as perguntas", () => {
  const ps = lerPerguntas(input);
  assert.equal(ps.length, 2);
  assert.equal(ps[1].multiSelect, true);
  assert.deepEqual(lerPerguntas({}), []);
  assert.deepEqual(lerPerguntas({ questions: [{ question: "x", options: [{ nada: 1 }, { label: "a" }] }] })[0].options, [{ label: "a", description: undefined }]);
});

test("escolhas viram answers no formato que o Claude aceitou", () => {
  const ps = lerPerguntas(input);
  let e0 = escolher(ps[0], undefined, "Azul");
  e0 = escolher(ps[0], e0, "Verde");
  let e1 = escolher(ps[1], undefined, "Maçã");
  e1 = escolher(ps[1], e1, "Uva");
  e1 = escolher(ps[1], e1, "Pera");
  e1 = escolher(ps[1], e1, "Uva");
  assert.equal(faltam(ps, { 0: e0 }), 1);
  assert.deepEqual(montarRespostas(ps, { 0: e0, 1: e1 }), { "Qual cor?": "Verde", "Quais frutas?": "Maçã, Pera" });
  assert.equal(faltam(ps, { 0: e0, 1: e1 }), 0);
});

test("outra resposta", () => {
  const ps = lerPerguntas(input);
  assert.deepEqual(comOutro(ps[0], { sel: ["Azul"] }, "Roxo"), { sel: [], outro: "Roxo" });
  assert.equal(respostaDe(comOutro(ps[1], { sel: ["Uva"] }, " Kiwi ")), "Uva, Kiwi");
  assert.equal(respostaDe({ sel: [], outro: "  " }), "");
  assert.equal(respondeNoClique(ps), false);
  assert.equal(respondeNoClique(ps.slice(0, 1)), true);
});
