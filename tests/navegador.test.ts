import { test } from "node:test";
import assert from "node:assert/strict";
import { abaNova, argsClaude, idDoPedido, pedidoDoNavegador, servidorAcp, enderecoCurto, enderecoDe, erroDoNavegador, medidas, partesDoTexto, pontoNaPagina, tecla, type TeclaNav } from "../src/navegador-logic.ts";

test("endereço: completa o que falta e busca o resto", () => {
  const casos: [string, string | null][] = [
    ["https://a.com/x", "https://a.com/x"],
    ["github.com/eu", "https://github.com/eu"],
    ["localhost:3000", "http://localhost:3000"],
    ["localhost", "http://localhost"],
    ["127.0.0.1:8080/a?b=1", "http://127.0.0.1:8080/a?b=1"],
    ["api.localhost:5173", "http://api.localhost:5173"],
    ["servidor:8080", "http://servidor:8080"],
    ["exemplo.com:8443", "https://exemplo.com:8443"],
    ["  ", null],
    ["como centralizar uma div", "https://www.bing.com/search?q=como%20centralizar%20uma%20div"],
    ["react", "https://www.bing.com/search?q=react"],
  ];
  for (const [de, para] of casos) assert.equal(enderecoDe(de), para, de);
});

test("endereço: nada além de http e https sai daqui", () => {
  for (const t of ["file:///etc/passwd", "javascript:alert(1)", "chrome://version", "data:text/html,oi"])
    assert.match(enderecoDe(t)!, /^https:\/\/www\.bing\.com/, t);
});

test("endereço curto só tira a barra do fim", () => {
  assert.equal(enderecoCurto("https://a.com/"), "https://a.com");
  assert.equal(enderecoCurto("https://a.com/b/"), "https://a.com/b/");
  assert.equal(enderecoCurto("about:blank"), "");
});

test("medidas: a do painel, ou a de um computador na mesma proporção", () => {
  assert.deepEqual(medidas({ largura: 640, altura: 700 }, false), { largura: 640, altura: 700 });
  assert.deepEqual(medidas({ largura: 640, altura: 700 }, true), { largura: 1280, altura: 1400 });
  assert.deepEqual(medidas({ largura: 1500, altura: 700 }, true), { largura: 1500, altura: 700 });
});

test("ponto: acompanha a escala e ignora a sobra", () => {
  const painel = { largura: 640, altura: 700 };
  assert.deepEqual(pontoNaPagina(320, 100, painel, { largura: 1280, altura: 1400 }), { x: 640, y: 200 });
  assert.equal(pontoNaPagina(10, 690, painel, { largura: 640, altura: 600 }), null);
  assert.equal(pontoNaPagina(-5, 10, painel, painel), null);
});

const t = (key: string, mais: Partial<TeclaNav> = {}) =>
  tecla({ key, code: "", keyCode: key.toUpperCase().charCodeAt(0), ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mais });

test("teclado: letra vai como tecla, acento vai como texto", () => {
  const a = t("a");
  assert.equal(a.tipo === "tecla" && a.msgs.length === 2 && a.msgs[0].text, "a");
  for (const k of ["ç", "é", "Dead", "Unidentified"]) assert.equal(t(k).tipo, "campo", k);
  assert.equal(t("a", { isComposing: true }).tipo, "campo");
  assert.equal(t("/", { ctrlKey: true, altKey: true }).tipo, "campo"); // AltGr no Windows
  const enter = t("Enter", { keyCode: 13 });
  assert.equal(enter.tipo === "tecla" && enter.msgs[0].text, "\r");
});

test("teclado: atalhos da página, do navegador e do Koda", () => {
  const ctrl = { ctrlKey: true };
  const tudo = t("a", ctrl);
  assert.ok(tudo.tipo === "tecla" && tudo.msgs[0].modifiers === 2 && !("text" in tudo.msgs[0]));
  assert.deepEqual(t("c", ctrl), { tipo: "copiar", recortar: false });
  assert.deepEqual(t("x", ctrl), { tipo: "copiar", recortar: true });
  assert.equal(t("v", ctrl).tipo, "campo");
  assert.equal(t("l", ctrl).tipo, "endereco");
  assert.deepEqual(t("F5"), { tipo: "ir", acao: "recarregar" });
  assert.deepEqual(t("ArrowLeft", { altKey: true }), { tipo: "ir", acao: "voltar" });
  assert.equal(t("b", ctrl).tipo, "koda");
  assert.equal(t("G", { ctrlKey: true, shiftKey: true }).tipo, "koda");
});

test("erros em português", () => {
  assert.match(erroDoNavegador("Navigation failed: net::ERR_CONNECTION_REFUSED"), /servidor está rodando/);
  assert.match(erroDoNavegador("net::ERR_ESTRANHO"), /ERR_ESTRANHO/);
  assert.equal(erroDoNavegador("Baixe o navegador em Extensões."), "Baixe o navegador em Extensões.");
});

test("aba aberta por um clique vem para a frente", () => {
  const aba = (tabId: string, active = false) => ({ tabId, active });
  assert.equal(abaNova(["t1"], [aba("t1", true), aba("t2")]), "t2");
  assert.equal(abaNova(["t1"], [aba("t1"), aba("t2", true)]), null);
  assert.equal(abaNova([], [aba("t1", true), aba("t2")]), null); // primeira lista
  assert.equal(abaNova(["t1", "t2"], [aba("t1", true)]), null);
});

test("texto pronto: curto letra a letra, longo em trechos", () => {
  assert.deepEqual(partesDoTexto("ação"), { tipo: "letra", partes: ["a", "ç", "ã", "o"] });
  assert.deepEqual(partesDoTexto("👍\r\n"), { tipo: "letra", partes: ["👍", "\r"] });
  const longo = partesDoTexto("é".repeat(8001));
  assert.deepEqual([longo.tipo, longo.partes.length, longo.partes.join("").length], ["trecho", 2, 8001]);
});

test("agente: o segredo não aparece na linha de comando", () => {
  const a = argsClaude("http://127.0.0.1:9/mcp");
  const s = JSON.parse(a[a.indexOf("--mcp-config") + 1]).mcpServers.koda;
  assert.deepEqual(s, { type: "http", url: "http://127.0.0.1:9/mcp", headers: { Authorization: "Bearer ${KODA_NAVEGADOR}" } });
  assert.deepEqual(servidorAcp("u", "s").headers, [{ name: "Authorization", value: "Bearer s" }]);
});

test("agente: pedido do Koda não se confunde com o do agente", () => {
  assert.equal(pedidoDoNavegador(idDoPedido("abc")), "abc");
  for (const id of ["12", '"x"', "toolu_1"]) assert.equal(pedidoDoNavegador(id), null);
});
