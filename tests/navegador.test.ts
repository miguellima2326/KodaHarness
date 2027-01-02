import { test } from "node:test";
import assert from "node:assert/strict";
import { argsClaude, enderecoCurto, enderecoDe, idDoPedido, lugarDe, mesmoLugar, pedidoDoNavegador, pontosDe, servidorAcp } from "../src/navegador-logic.ts";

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
    ["como centralizar uma div", "https://www.google.com/search?q=como%20centralizar%20uma%20div"],
    ["react", "https://www.google.com/search?q=react"],
  ];
  for (const [de, para] of casos) assert.equal(enderecoDe(de), para, de);
});

test("endereço: nada além de http e https sai daqui", () => {
  for (const t of ["file:///etc/passwd", "javascript:alert(1)", "chrome://version", "data:text/html,oi"])
    assert.match(enderecoDe(t)!, /^https:\/\/www\.google\.com/, t);
});

test("endereço curto só tira a barra do fim", () => {
  assert.equal(enderecoCurto("https://a.com/"), "https://a.com");
  assert.equal(enderecoCurto("https://a.com/b/"), "https://a.com/b/");
  assert.equal(enderecoCurto("about:blank"), "");
});

test("lugar: o do painel, e o zoom de um computador", () => {
  const c = { left: 640.4, top: 60, width: 640, height: 700 };
  assert.deepEqual(lugarDe(c, false), { x: 640, y: 60, largura: 640, altura: 700, zoom: 1 });
  assert.equal(lugarDe(c, true)!.zoom, 0.5);
  assert.equal(lugarDe({ ...c, width: 1500 }, true)!.zoom, 1);
  assert.equal(lugarDe({ ...c, width: 0 }, false), null);
  assert.ok(mesmoLugar(lugarDe(c, false), lugarDe({ ...c, left: 640.1 }, false)) && !mesmoLugar(lugarDe(c, false), null));
});

test("pontos: pegam um menu pequeno em qualquer canto, sem sair do painel", () => {
  const l = lugarDe({ left: 500, top: 60, width: 611, height: 733 }, false)!;
  const p = pontosDe(l);
  assert.ok(p.every(({ x, y }) => x > 500 && x < 1111 && y > 60 && y < 793));
  for (let x = 500; x <= 1111 - 100; x += 37) for (let y = 60; y <= 793 - 100; y += 37)
    assert.ok(p.some((q) => q.x >= x && q.x <= x + 100 && q.y >= y && q.y <= y + 100), `${x},${y}`);
  assert.ok(p.length < 120);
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
