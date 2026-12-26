import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FUNDOS, PRONTAS, TERMINAL, codigoDa, contraste, cores, deHsv, legivel, lerAparencia, lerCodigo, misturar, paraHsv, textoSobre, variaveis } from "../src/tema-logic.ts";

const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
const EXTREMAS = ["#000000", "#ffffff", "#fff9b0", "#0a1a6b", "#ff0000", "#0582c3", "#808080", "#ff7a00", "#17181c"];
const MODOS = ["escuro", "claro"] as const;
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
  assert.deepEqual(lerAparencia(undefined, "menta"), { cor: "menta", tema: "escuro" });
  assert.deepEqual(lerAparencia(undefined, undefined), { cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia(undefined, "toString"), { cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "azul" }, "menta"), { cor: "azul", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "#ABCDEF" }), { cor: "#abcdef", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "constructor" }), { cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: 12 }, "lilas"), { cor: "lilas", tema: "escuro" });
  assert.deepEqual(lerAparencia(null), { cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia("lixo"), { cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "rosa", tema: "claro" }), { cor: "rosa", tema: "claro" });
  assert.deepEqual(lerAparencia({ cor: "rosa", tema: "roxo" }), { cor: "rosa", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "xx", tema: "sistema" }), { cor: "limao", tema: "sistema" });
});

test("no padrão, as cores são as de sempre e iguais às do App.css", () => {
  const c = cores({ cor: "limao" }, "escuro");
  assert.deepEqual(c, {
    cheio: "#b6f23c", cheioHover: "#cdf77a", borda: "#b6f23c", sobre: "#17181c", texto: "#b6f23c", textoForte: "#cdf77a", dorme: "#b6f23c",
    sucesso: "#b6f23c", verdeTerminal: "#b6f23c",
  });
  for (const [nome, valor] of Object.entries(variaveis(c))) assert.ok(css.includes(`  ${nome}: ${valor};`), `${nome}: ${valor}`);
});

test("no escuro, as cores prontas já servem de texto, sem ajuste", () => {
  for (const p of Object.values(PRONTAS)) assert.equal(legivel(p.cor, "escuro"), p.cor, p.nome);
});

test("contraste: referências conhecidas", () => {
  assert.equal(contraste("#000000", "#ffffff"), 21);
  assert.equal(contraste("#123456", "#123456"), 1);
});

test("texto sobre a cor: pelo menos 4,5:1 em toda a faixa, também com o mouse em cima", () => {
  for (const cor of [...faixa(17), ...EXTREMAS]) {
    const c = cores({ cor }, "claro");
    assert.equal(c.sobre, textoSobre(cor));
    assert.ok(contraste(c.cheio, c.sobre) >= 4.5, `${cor} com ${c.sobre}`);
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, `${cor} hover ${c.cheioHover} com ${c.sobre}`);
  }
  for (const id of Object.keys(PRONTAS)) {
    const c = cores({ cor: id }, "escuro");
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, id);
  }
});

test("destaque em texto: 4,5:1 nos fundos e nas etiquetas; botão sempre com contorno visível", () => {
  for (const modo of MODOS) for (const cor of [...faixa(17), ...EXTREMAS, ...Object.keys(PRONTAS)]) {
    const c = cores({ cor }, modo);
    assert.ok(contraste(c.dorme, "#17181c") >= 4.5, `${cor} dormindo`);
    for (const f of FUNDOS[modo]) {
      assert.ok(contraste(c.texto, f) >= 4.5, `${cor} → ${c.texto} em ${f}`);
      assert.ok(contraste(c.texto, misturar(f, c.texto, 0.12)) >= 4.5, `${cor} → ${c.texto} em etiqueta`);
      assert.ok(contraste(c.textoForte, f) >= 4.5, `${cor} link`);
      assert.ok(contraste(c.borda, f) >= 3, `${cor} borda`);
    }
  }
});

test("fora do limão, nada fica com o verde da marca", () => {
  for (const cor of ["lilas", "menta", "#ff0000"]) assert.ok(!JSON.stringify(cores({ cor }, "escuro")).match(/b6f23c|cdf77a/i), cor);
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

/* ---------- App.css ---------- */
const bloco = (seletor: string) => {
  const i = css.indexOf(`${seletor} {`);
  return Object.fromEntries([...css.slice(i, css.indexOf("\n}", i)).matchAll(/^ {2}(--[\w-]+): (.+?);/gm)].map((m) => [m[1], m[2]]));
};
const VARS = { escuro: bloco(":root"), claro: { ...bloco(":root"), ...bloco(':root[data-tema="claro"]') } };
const deRgb = (t: string) => "#" + t.split(" ").map((v) => Number(v).toString(16).padStart(2, "0")).join("");

test("os fundos usados nas contas são os do App.css", () => {
  for (const m of MODOS) assert.deepEqual(["--bg", "--panel", "--panel-2", "--panel-3"].map((v) => VARS[m][v]), FUNDOS[m]);
});

test("toda cor do App.css é variável, e toda variável de cor tem versão clara", () => {
  const fim = css.indexOf("\n}", css.indexOf(':root[data-tema="claro"]'));
  const sem = css.slice(fim).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(sem.match(/#[0-9a-f]{3,8}\b(?=[^{}]*[;}])/gi) ?? [], []);
  const usadas = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const deOutroLugar = ["--cor"];
  for (const v of usadas) assert.ok(v in VARS.escuro || deOutroLugar.includes(v), `${v} não existe`);
  const iguais = ["--aviso-forte", "--perigo-forte", "--tinta", "--tinta-selo", "--branco", "--radius", "--mono", "--on-aviso"];
  const claro = bloco(':root[data-tema="claro"]');
  for (const v of Object.keys(VARS.escuro))
    assert.ok(v in claro || iguais.includes(v) || /^--(accent|on-accent|sucesso|rosto)/.test(v), `${v} sem versão clara`);
});

// [texto, fundos, tinta suave por cima do fundo?]
const TEXTOS: [string, string[], [string, number]?][] = [
  ...["--text", "--muted", "--faint", "--green", "--red", "--amber", "--text-2", "--texto-lista", "--texto-nome", "--aviso-txt", "--erro-txt", "--erro-txt-2", "--erro-txt-3", "--ok-txt", "--risco", "--falha", "--etapa-spec", "--etapa-plano"]
    .map((v): [string, string[]] => [v, ["--bg", "--panel", "--panel-2", "--panel-3"]]),
  ...["--texto-codigo", "--texto-saida", "--texto-resultado", "--erro-saida", "--linha-num", "--diff-add", "--diff-del", "--hl-chave", "--hl-texto", "--hl-numero", "--hl-coment", "--hl-funcao", "--hl-tipo", "--hl-atributo", "--hl-meta"]
    .map((v): [string, string[]] => [v, ["--codigo-bloco", "--codigo-fundo"]]),
  ...["--texto-codigo", "--linha-num-add", "--hl-chave", "--hl-texto", "--hl-numero", "--hl-coment", "--hl-funcao", "--hl-tipo", "--hl-atributo", "--hl-meta"]
    .map((v): [string, string[], [string, number]] => [v, ["--codigo-bloco"], ["--diff2-add-rgb", 0.141]]),
  ...["--texto-codigo", "--linha-num-del", "--hl-chave", "--hl-texto", "--hl-numero", "--hl-coment", "--hl-funcao", "--hl-tipo", "--hl-atributo", "--hl-meta"]
    .map((v): [string, string[], [string, number]] => [v, ["--codigo-bloco"], ["--diff2-del-rgb", 0.149]]),
  ["--amber", ["--panel", "--bg", "--panel-3"], ["--aviso-luz-rgb", 0.133]],
  ["--aviso-txt", ["--panel", "--bg"], ["--aviso-suave-rgb", 0.071]],
  ["--green", ["--panel", "--bg"], ["--verde-luz-rgb", 0.078]],
  ["--green", ["--panel"], ["--verde-suave-rgb", 0.133]],
  ["--red", ["--panel", "--bg"], ["--vermelho-suave-rgb", 0.102]],
  ["--erro-txt", ["--panel", "--bg"], ["--erro-luz-rgb", 0.078]],
  ["--text", ["--codigo-linha", "--menu"]], ["--muted", ["--menu"]],
];
test("tema claro: todo texto tem pelo menos 4,5:1", () => {
  const v = VARS.claro, ruins: string[] = [];
  for (const [t, fundos, tinta] of TEXTOS) for (const f of fundos) {
    const fundo = tinta ? misturar(v[f], deRgb(v[tinta[0]]), tinta[1]) : v[f];
    const c = contraste(v[t], fundo);
    if (c < 4.5) ruins.push(`${t} em ${f}${tinta ? " + " + tinta[0] : ""}: ${c.toFixed(2)}`);
  }
  assert.deepEqual(ruins, []);
});

test("terminal claro: todas as cores dos programas dão leitura", () => {
  const fundo = VARS.claro["--panel"];
  for (const [nome, cor] of Object.entries({ ...TERMINAL.claro, brightGreen: cores({ cor: "limao" }, "claro").verdeTerminal }))
    assert.ok(contraste(cor, fundo) >= 4.5, `${nome}: ${contraste(cor, fundo).toFixed(2)}`);
});
