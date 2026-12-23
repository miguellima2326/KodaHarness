import { test } from "node:test";
import assert from "node:assert/strict";
import { posicaoDaLista } from "../src/lista-logic.ts";
import { estadoDe } from "../src/comparar-logic.ts";

const janela = { largura: 1000, altura: 700 };
const botao = (left: number, top: number) => ({ left, top, right: left + 200, bottom: top + 30, width: 200 });

test("lista grande: escolhe o lado com espaço e limita a altura para rolar", () => {
  const p = posicaoDaLista(botao(100, 500), { largura: 280, altura: 900 }, janela, true, false);
  assert.equal(p.top, "auto");
  assert.equal(p.maxHeight, 380);
  assert.equal(posicaoDaLista(botao(100, 40), { largura: 280, altura: 200 }, janela, false, false).top, 76);
});

test("não sai pela direita; na largura do botão quando pedido", () => {
  assert.equal(posicaoDaLista(botao(790, 100), { largura: 280, altura: 100 }, janela, true, false).left, 710);
  assert.equal(posicaoDaLista(botao(100, 100), { largura: 280, altura: 100 }, janela, true, true).width, 200);
});

test("comparação reaberta: sessão do histórico ainda não lida conta como terminada", () => {
  const p = { id: "1", engine: "claude", model: "", cwd: "/w" } as any;
  assert.equal(estadoDe(p, { status: "idle", items: [], loaded: false }), "terminou");
  assert.equal(estadoDe(p, { status: "idle", items: [], loaded: true }), "novo");
});
