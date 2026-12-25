import { test } from "node:test";
import assert from "node:assert/strict";
import { alternar, arranjo, ehAtalhoDaBarra, escFecha, painelAoMudar, rotuloDaBarra } from "../src/layout-logic.ts";

const ver = (largura: number, recolhida = false, gaveta = false) => arranjo({ largura, recolhida, gaveta });

test("com a barra aberta, as alterações ficam ao lado só quando cabem", () => {
  assert.deepEqual(ver(1280), { barra: "lado", alteracoes: "lado", compacto: false });
  assert.equal(ver(1080).alteracoes, "lado");
  assert.equal(ver(1070).alteracoes, "lado");
  assert.equal(ver(1069).alteracoes, "cima");
  assert.equal(ver(960).alteracoes, "cima");
  assert.equal(ver(860).alteracoes, "cima");
});

test("recolher a barra devolve espaço para as alterações", () => {
  assert.deepEqual(ver(960, true), { barra: "fora", alteracoes: "lado", compacto: false });
  assert.equal(ver(780, true).alteracoes, "lado");
  assert.equal(ver(779, true).alteracoes, "cima");
});

test("janela estreita: a barra sai da frente e volta como gaveta", () => {
  assert.equal(ver(710).barra, "lado");
  assert.equal(ver(709).barra, "fora");
  assert.equal(ver(709, false, true).barra, "gaveta");
  assert.equal(ver(480).alteracoes, "cima");
});

test("a gaveta não ocupa lugar da conversa, e com a barra ao lado não existe", () => {
  assert.equal(ver(960, true, true).barra, "gaveta");
  assert.equal(ver(960, true, true).alteracoes, "lado");
  assert.equal(ver(1280, false, true).barra, "lado");
});

test("Ctrl+B muda a preferência só em janela larga", () => {
  assert.deepEqual(alternar({ largura: 1280, recolhida: false, gaveta: false }), { recolhida: true, gaveta: false });
  assert.deepEqual(alternar({ largura: 1280, recolhida: true, gaveta: false }), { recolhida: false, gaveta: false });
  assert.deepEqual(alternar({ largura: 480, recolhida: false, gaveta: false }), { recolhida: false, gaveta: true });
  assert.deepEqual(alternar({ largura: 480, recolhida: true, gaveta: true }), { recolhida: true, gaveta: false });
  assert.deepEqual(alternar({ largura: 1280, recolhida: true, gaveta: true }), { recolhida: true, gaveta: false });
});

test("no terminal, Ctrl+B é do programa; no macOS vale Cmd+B", () => {
  const b = { key: "b", ctrlKey: true };
  assert.ok(ehAtalhoDaBarra(b, { mac: false, terminal: false }));
  assert.ok(ehAtalhoDaBarra({ ...b, key: "B" }, { mac: false, terminal: false }));
  assert.ok(!ehAtalhoDaBarra(b, { mac: false, terminal: true }));
  assert.ok(!ehAtalhoDaBarra({ ...b, shiftKey: true }, { mac: false, terminal: false }));
  assert.ok(!ehAtalhoDaBarra(b, { mac: true, terminal: false }));
  assert.ok(ehAtalhoDaBarra({ key: "b", metaKey: true }, { mac: true, terminal: true }));
  assert.ok(!ehAtalhoDaBarra({ key: "b" }, { mac: false, terminal: false }));
});

test("Esc fecha uma camada por vez, da mais alta para a mais baixa", () => {
  const nada = { lista: false, gaveta: false, cima: false, campo: false, terminal: false };
  assert.equal(escFecha(nada), null);
  assert.equal(escFecha({ ...nada, lista: true, gaveta: true, cima: true }), null);
  assert.equal(escFecha({ ...nada, gaveta: true, cima: true, campo: true }), "gaveta");
  assert.equal(escFecha({ ...nada, cima: true, campo: true }), "campo");
  assert.equal(escFecha({ ...nada, cima: true }), "alteracoes");
  assert.equal(escFecha({ ...nada, cima: true, terminal: true }), null);
});

test("mudar de tamanho não fecha as alterações, e fechar em janela estreita não mexe na preferência", () => {
  // Abertas ao lado, a janela diminui: continuam abertas, por cima.
  assert.deepEqual(painelAoMudar("cima", { ligado: true, porCima: false }), { ligado: true, porCima: true });
  // Abertas só por cima, a janela cresce: vão para o lado.
  assert.deepEqual(painelAoMudar("lado", { ligado: false, porCima: true }), { ligado: true, porCima: false });
  assert.deepEqual(painelAoMudar("lado", { ligado: false, porCima: false }), { ligado: false, porCima: false });
  assert.deepEqual(painelAoMudar("lado", { ligado: true, porCima: false }), { ligado: true, porCima: false });
});

test("o botão da barra diz quem espera", () => {
  assert.equal(rotuloDaBarra(0, false, false), "Mostrar a barra lateral (Ctrl+B)");
  assert.equal(rotuloDaBarra(1, true, false), "Mostrar a barra lateral (Ctrl+B) · 1 sessão esperando você · atualização do Koda");
  assert.equal(rotuloDaBarra(3, false, true), "Mostrar a barra lateral (Cmd+B) · 3 sessões esperando você");
});
