import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APARENCIA_PADRAO, PRONTAS, TONS, TERMINAL, codigoDa, contraste, cores, coresDoCelular, deHsv, legivel, lerAparencia, lerCodigo, misturar, paraHsv, textoSobre, variaveis, type Tom } from "../src/tema-logic.ts";

const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
const EXTREMAS = ["#000000", "#ffffff", "#fff9b0", "#0a1a6b", "#ff0000", "#0582c3", "#808080", "#ff7a00", "#17181c"];
const TODOS = Object.keys(TONS) as Tom[];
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
  assert.deepEqual(lerAparencia(undefined, "menta"), { ...APARENCIA_PADRAO, cor: "menta", tema: "escuro" });
  assert.deepEqual(lerAparencia(undefined, undefined), { ...APARENCIA_PADRAO, cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia(undefined, "toString"), { ...APARENCIA_PADRAO, cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "azul" }, "menta"), { ...APARENCIA_PADRAO, cor: "azul", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "#ABCDEF" }), { ...APARENCIA_PADRAO, cor: "#abcdef", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "constructor" }), { ...APARENCIA_PADRAO, cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: 12 }, "lilas"), { ...APARENCIA_PADRAO, cor: "lilas", tema: "escuro" });
  assert.deepEqual(lerAparencia(null), { ...APARENCIA_PADRAO, cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia("lixo"), { ...APARENCIA_PADRAO, cor: "limao", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "rosa", tema: "claro" }), { ...APARENCIA_PADRAO, cor: "rosa", tema: "claro" });
  assert.deepEqual(lerAparencia({ cor: "rosa", tema: "roxo" }), { ...APARENCIA_PADRAO, cor: "rosa", tema: "escuro" });
  assert.deepEqual(lerAparencia({ cor: "xx", tema: "sistema" }), { ...APARENCIA_PADRAO, cor: "limao", tema: "sistema" });
  assert.deepEqual(lerAparencia({ tomEscuro: "preto", tomClaro: "creme" }), { ...APARENCIA_PADRAO, tomEscuro: "preto", tomClaro: "creme" });
  assert.deepEqual(lerAparencia({ tomEscuro: "creme", tomClaro: 3 }), APARENCIA_PADRAO);
});

test("no padrão, as cores são as de sempre e iguais às do App.css", () => {
  const c = cores({ cor: "limao" }, "grafite");
  assert.deepEqual(c, {
    cheio: "#b6f23c", cheioHover: "#cdf77a", borda: "#b6f23c", sobre: "#17181c", texto: "#b6f23c", textoForte: "#cdf77a", dorme: "#b6f23c",
    sucesso: "#b6f23c", verdeTerminal: "#b6f23c",
  });
  for (const [nome, valor] of Object.entries(variaveis(c))) assert.ok(css.includes(`  ${nome}: ${valor};`), `${nome}: ${valor}`);
});

test("no escuro, as cores prontas já servem de texto, sem ajuste", () => {
  for (const p of Object.values(PRONTAS)) assert.equal(legivel(p.cor, "grafite"), p.cor, p.nome);
});

test("contraste: referências conhecidas", () => {
  assert.equal(contraste("#000000", "#ffffff"), 21);
  assert.equal(contraste("#123456", "#123456"), 1);
});

test("texto sobre a cor: pelo menos 4,5:1 em toda a faixa, também com o mouse em cima", () => {
  for (const cor of [...faixa(17), ...EXTREMAS]) {
    const c = cores({ cor }, "branco");
    assert.equal(c.sobre, textoSobre(cor));
    assert.ok(contraste(c.cheio, c.sobre) >= 4.5, `${cor} com ${c.sobre}`);
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, `${cor} hover ${c.cheioHover} com ${c.sobre}`);
  }
  for (const id of Object.keys(PRONTAS)) {
    const c = cores({ cor: id }, "grafite");
    assert.ok(contraste(c.cheioHover, c.sobre) >= 4.5, id);
  }
});

test("destaque em texto: 4,5:1 nos fundos e nas etiquetas; botão sempre com contorno visível", () => {
  for (const tom of TODOS) for (const cor of [...faixa(51), ...EXTREMAS, ...Object.keys(PRONTAS)]) {
    const c = cores({ cor }, tom);
    assert.ok(contraste(c.dorme, "#17181c") >= 4.5, `${cor} dormindo`);
    for (const f of TONS[tom].fundos) {
      assert.ok(contraste(c.texto, f) >= 4.5, `${cor} → ${c.texto} em ${f}`);
      assert.ok(contraste(c.texto, misturar(f, c.texto, 0.12)) >= 4.5, `${cor} → ${c.texto} em etiqueta`);
      assert.ok(contraste(c.textoForte, f) >= 4.5, `${cor} link`);
      assert.ok(contraste(c.borda, f) >= 3, `${cor} borda`);
    }
  }
});

test("fora do limão, nada fica com o verde da marca", () => {
  for (const cor of ["lilas", "menta", "#ff0000"]) assert.ok(!JSON.stringify(cores({ cor }, "grafite")).match(/b6f23c|cdf77a/i), cor);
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
  if (i < 0) return {};
  return Object.fromEntries([...css.slice(i, css.indexOf("\n}", i)).matchAll(/^ {2}(--[\w-]+): (.+?);/gm)].map((m) => [m[1], m[2]]));
};
const VARS = Object.fromEntries(TODOS.map((t) => [t, {
  ...bloco(":root"), ...(TONS[t].modo === "claro" ? bloco(':root[data-tema="claro"]') : {}), ...bloco(`:root[data-tom="${t}"]`),
}])) as Record<Tom, Record<string, string>>;
const deRgb = (t: string) => "#" + t.split(" ").map((v) => Number(v).toString(16).padStart(2, "0")).join("");

test("os fundos usados nas contas são os do App.css", () => {
  for (const t of TODOS) assert.deepEqual(["--bg", "--panel", "--panel-2", "--panel-3"].map((v) => VARS[t][v]), TONS[t].fundos);
});

test("toda cor do App.css é variável, e toda variável de cor tem versão clara", () => {
  const fim = css.indexOf("\n}", css.indexOf(':root[data-tom="creme"]'));
  const sem = css.slice(fim).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(sem.match(/#[0-9a-f]{3,8}\b(?=[^{}]*[;}])/gi) ?? [], []);
  const usadas = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const deOutroLugar = ["--cor"];
  for (const v of usadas) assert.ok(v in VARS.grafite || deOutroLugar.includes(v), `${v} não existe`);
  const iguais = ["--aviso-forte", "--perigo-forte", "--tinta", "--tinta-selo", "--branco", "--radius", "--mono", "--on-aviso"];
  const claro = bloco(':root[data-tema="claro"]');
  for (const v of Object.keys(VARS.grafite))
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
// No Grafite, estes ficam como sempre foram (FR-005 e FR-008).
const ANTIGOS = ["--faint", "--hl-coment", "--linha-num", "--linha-num-add", "--linha-num-del"];
test("nos seis tons, todo texto tem pelo menos 4,5:1", () => {
  const ruins: string[] = [];
  for (const tom of TODOS) for (const [t, fundos, tinta] of TEXTOS) for (const f of fundos) {
    if (tom === "grafite" && ANTIGOS.includes(t)) continue;
    const v = VARS[tom];
    const c = contraste(v[t], tinta ? misturar(v[f], deRgb(v[tinta[0]]), tinta[1]) : v[f]);
    if (c < 4.5) ruins.push(`${tom}: ${t} ${v[t]} em ${f}${tinta ? " + " + tinta[0] : ""}: ${c.toFixed(2)}`);
  }
  assert.deepEqual(ruins, []);
});

test("terminal claro: todas as cores dos programas dão leitura", () => {
  for (const tom of ["branco", "cinza", "creme"] as const)
    for (const [nome, cor] of Object.entries({ ...TERMINAL.claro, brightGreen: cores({ cor: "limao" }, tom).verdeTerminal }))
      assert.ok(contraste(cor, VARS[tom]["--panel"]) >= 4.5, `${tom} ${nome}: ${contraste(cor, VARS[tom]["--panel"]).toFixed(2)}`);
});

test("celular: no padrão nada muda, e em todo tom as cores são válidas e legíveis", () => {
  const pagina = readFileSync(new URL("../src-tauri/src/celular/pagina.css", import.meta.url), "utf8");
  const padrao = coresDoCelular(VARS.grafite, cores({ cor: "limao" }, "grafite"), "grafite");
  for (const [n, v] of Object.entries(padrao)) assert.ok(pagina.includes(` --${n}: ${v};`), `${n}: ${v}`);
  const depois = pagina.slice(pagina.indexOf("}") + 1);
  assert.deepEqual(depois.match(/#[0-9a-f]{6,8}\b/gi) ?? [], []);
  for (const tom of TODOS) for (const cor of [...EXTREMAS, ...Object.keys(PRONTAS)]) {
    const c = coresDoCelular(VARS[tom], cores({ cor }, tom), tom);
    for (const [n, v] of Object.entries(c)) assert.match(v, /^#[0-9a-f]{6}([0-9a-f]{2})?$/, `${tom} ${n}`);
    for (const [t, f] of [["texto", "bg"], ["muted", "panel"], ["lista", "panel-3"], ["limao", "panel"], ["sobre-destaque", "destaque"], ["ambar", "bg"], ["erro", "erro-fundo"], ["texto", "codigo"]])
      assert.ok(contraste(c[t], c[f]) >= 4.5, `${tom} ${cor}: ${t} em ${f}: ${contraste(c[t], c[f]).toFixed(2)}`);
  }
});

test("cor encurtada pelo build chega inteira ao celular", () => {
  const nomes = ["--bg", "--panel", "--panel-2", "--panel-3", "--line", "--line-2", "--text", "--muted", "--faint", "--texto-lista", "--borda-foco", "--codigo-bloco", "--amber", "--erro-txt-2", "--red"];
  const curtas = Object.fromEntries(nomes.map((n) => [n, "#0af"]));
  for (const tom of ["preto", "branco"] as const) {
    const m = coresDoCelular(curtas, cores(APARENCIA_PADRAO, tom), tom);
    assert.equal(m.bg, "#00aaff");
    assert.equal(m["ambar-borda"], "#00aaff66");
    for (const [nome, cor] of Object.entries(m)) assert.match(cor, /^#[0-9a-f]{6}([0-9a-f]{2})?$/, `${tom} ${nome}`);
  }
});
