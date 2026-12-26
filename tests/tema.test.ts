import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FUNDOS, PRONTAS, codigoDa, contraste, cores, deHsv, legivel, lerAparencia, lerCodigo, misturar, paraHsv, textoSobre, variaveis } from "../src/tema-logic.ts";

const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
const EXTREMAS = ["#000000", "#ffffff", "#fff9b0", "#0a1a6b", "#ff0000", "#0582c3", "#808080", "#ff7a00", "#17181c"];
function* faixa(passo: number) {
  for (let r = 0; r < 256; r += passo) for (let g = 0; g < 256; g += passo) for (let b = 0; b < 256; b += passo)
    yield "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

test("código da cor: aceita com e sem #, curto e maiúsculo; recusa o resto", () => {
  assert.equal(lerCodigo("#7FE0B8"), "#7fe0b8");
  assert.equal(lerCodigo(" 7fe0b8 "), "#7fe0b8");
  assert.equal(lerCodigo("#7eb"), "#77eebb");
  for (const ruim of ["", "#", "#12", "#12345", "#1234567", "#ggg", "red", "#fff;}", "rgb(0,0,0)"]) assert.equal(lerCodigo(ruim), null, ruim);
});

test("configuração: migra a cor antiga e ignora valor estragado", () => {
  assert.deepEqual(lerAparencia(undefined, "menta"), { cor: "menta" });
  assert.deepEqual(lerAparencia(undefined, undefined), { cor: "limao" });
  assert.deepEqual(lerAparencia(undefined, "toString"), { cor: "limao" });
  assert.deepEqual(lerAparencia({ cor: "azul" }, "menta"), { cor: "azul" });
  assert.deepEqual(lerAparencia({ cor: "#ABCDEF" }), { cor: "#abcdef" });
  assert.deepEqual(lerAparencia({ cor: "constructor" }), { cor: "limao" });
  assert.deepEqual(lerAparencia({ cor: 12 }, "lilas"), { cor: "lilas" });
  assert.deepEqual(lerAparencia(null), { cor: "limao" });
  assert.deepEqual(lerAparencia("lixo"), { cor: "limao" });
});

test("no padrão, as cores são as de sempre e iguais às do App.css", () => {
  const c = cores({ cor: "limao" });
  assert.deepEqual(c, {
    cheio: "#b6f23c", cheioHover: "#cdf77a", borda: "#b6f23c", sobre: "#17181c", texto: "#b6f23c", textoClaro: "#cdf77a",
    sucesso: "#b6f23c", verdeTerminal: "#b6f23c",
  });
  for (const [nome, valor] of Object.entries(variaveis(c))) assert.ok(css.includes(`  ${nome}: ${valor};`), `${nome}: ${valor}`);
});

test("as cores prontas já servem de texto, sem ajuste", () => {
  for (const p of Object.values(PRONTAS)) assert.equal(legivel(p.cor), p.cor, p.nome);
});

test("contraste: referências conhecidas", () => {
  assert.equal(contraste("#000000", "#ffffff"), 21);
  assert.equal(contraste("#123456", "#123456"), 1);
});

test("texto sobre a cor: pelo menos 4,5:1 em toda a faixa, também com o mouse em cima", () => {
  for (const cor of [...faixa(17), ...EXTREMAS]) {
    const c = cores({ cor });
    assert.equal(c.sobre, textoSobre(cor));
    assert.ok(contraste(c.cheio, c.sobre) >= 4.5, `${cor} com ${c.sobre}`);
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, `${cor} hover ${c.cheioHover} com ${c.sobre}`);
  }
  for (const id of Object.keys(PRONTAS)) {
    const c = cores({ cor: id });
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, id);
  }
});

test("destaque em texto: 4,5:1 nos fundos e nas etiquetas; botão sempre com contorno visível", () => {
  for (const cor of [...faixa(17), ...EXTREMAS]) {
    const c = cores({ cor });
    for (const f of FUNDOS) {
      assert.ok(contraste(c.texto, f) >= 4.5, `${cor} → ${c.texto} em ${f}`);
      assert.ok(contraste(c.texto, misturar(f, c.texto, 0.12)) >= 4.5, `${cor} → ${c.texto} em etiqueta`);
      assert.ok(contraste(c.textoClaro, f) >= 4.5, `${cor} claro`);
      assert.ok(contraste(c.borda, f) >= 3, `${cor} borda`);
    }
  }
});

test("fora do limão, nada fica com o verde da marca", () => {
  for (const cor of ["lilas", "menta", "#ff0000"]) assert.ok(!JSON.stringify(cores({ cor })).match(/b6f23c|cdf77a/i), cor);
});

test("ir e voltar pelo seletor não muda a cor de forma visível", () => {
  assert.deepEqual(paraHsv("#ff0000"), { h: 0, s: 100, v: 100 });
  assert.equal(deHsv({ h: 240, s: 100, v: 100 }), "#0000ff");
  assert.equal(deHsv({ h: 0, s: 0, v: 0 }), "#000000");
  for (const cor of [...faixa(51), ...Object.keys(PRONTAS).map(codigoDa)]) {
    const v = deHsv(paraHsv(cor));
    for (const i of [1, 3, 5]) assert.ok(Math.abs(parseInt(cor.slice(i, i + 2), 16) - parseInt(v.slice(i, i + 2), 16)) <= 4, `${cor} → ${v}`);
  }
});

test("o verde da marca só aparece no bloco de variáveis do App.css", () => {
  const depois = css.slice(css.indexOf("}") + 1);
  assert.deepEqual(depois.match(/#(b6f23c|c5f562|cdf77a)[0-9a-f]*/gi) ?? [], []);
});
