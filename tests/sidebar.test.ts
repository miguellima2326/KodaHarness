import { test } from "node:test";
import assert from "node:assert/strict";
import { organizar, grupoAberto, alternar, cortarLista, faixaDeTempo, projetoDaSelecionada, proximoNumero, separarPorLugar, type OpcoesLista } from "../src/sidebar-logic.ts";

const DIA = 86_400_000;
const agora = 100 * DIA;
const s = (localId: string, cwd: string, diasAtras: number, extra: Partial<{ live: boolean; status: string; engine: string; title: string }> = {}) => ({
  localId, cwd, title: extra.title ?? `sessão ${localId}`, engine: extra.engine ?? "claude", updatedMs: agora - diasAtras * DIA,
  live: extra.live ?? false, status: extra.status ?? "idle",
});
const base: OpcoesLista = { busca: "", agente: "all", agora, dias: 7, mostrarAntigas: false, fixados: [], escondidos: [] };
const lista = [
  s("1", "/p/api", 1), s("2", "/p/api", 40), s("3", "/p/site", 2), s("4", "/home", 60),
  s("5", "/home", 90, { live: true }), s("6", "/p/velho", 200, { title: "login antigo" }),
];

test("só o recente, com contagem das antigas", () => {
  const r = organizar(lista, base);
  assert.deepEqual(r.ativas.map((x) => x.localId), ["5"]);
  assert.deepEqual(r.grupos.map((g) => [g.cwd, g.sessoes.map((x) => x.localId)]), [["/p/api", ["1"]], ["/p/site", ["3"]]]);
  assert.equal(r.antigas, 3);
  const todas = organizar(lista, { ...base, mostrarAntigas: true });
  assert.deepEqual(todas.grupos.map((g) => g.cwd), ["/p/api", "/p/site", "/home", "/p/velho"]);
  assert.equal(organizar(lista, { ...base, dias: 0 }).antigas, 0);
});

test("fixado fica no topo e ignora o período", () => {
  const r = organizar(lista, { ...base, fixados: ["/p/velho"] });
  assert.deepEqual(r.grupos.map((g) => [g.cwd, g.fixado]), [["/p/velho", true], ["/p/api", false], ["/p/site", false]]);
});

test("escondido some, mas ativas e busca continuam", () => {
  const r = organizar(lista, { ...base, escondidos: ["/p/api", "/home"] });
  assert.deepEqual(r.grupos.map((g) => g.cwd), ["/p/site"]);
  assert.equal(r.escondidos, 2);
  assert.deepEqual(r.ativas.map((x) => x.localId), ["5"]);
  const b = organizar(lista, { ...base, escondidos: ["/p/velho"], busca: "LOGIN" });
  assert.deepEqual(b.grupos.map((g) => [g.cwd, g.sessoes.length]), [["/p/velho", 1]]);
  assert.equal(b.antigas, 0);
});

test("filtro por agente", () => {
  const r = organizar([s("1", "/a", 1, { engine: "codex" }), s("2", "/b", 1)], { ...base, agente: "codex" });
  assert.deepEqual(r.grupos.map((g) => g.cwd), ["/a"]);
});

test("grupo aberto e alternar", () => {
  const ab = new Set(["/a"]);
  assert.equal(grupoAberto("/a", ab, false), true);
  assert.equal(grupoAberto("/b", ab, false), false);
  assert.equal(grupoAberto("/b", ab, true), true);
  assert.equal(grupoAberto("/b", ab, false, "/b"), true);
  assert.deepEqual(alternar(["a"], "b"), ["a", "b"]);
  assert.deepEqual(alternar(["a", "b"], "a"), ["b"]);
  assert.deepEqual(alternar(["a"], "a", true), ["a"]);
});

test("o projeto só abre sozinho se a sessão está dentro dele e não foi recolhido", () => {
  assert.equal(projetoDaSelecionada(s("a", "/p/loja", 1)), "/p/loja");
  assert.equal(projetoDaSelecionada(s("a", "/p/loja", 1, { live: true })), undefined);
  assert.equal(projetoDaSelecionada(s("a", "/p/loja", 1), "a"), undefined);
  assert.equal(projetoDaSelecionada(s("b", "/p/loja", 1), "a"), "/p/loja");
  assert.equal(projetoDaSelecionada(undefined), undefined);
});

test("separa este computador das máquinas por SSH (specs/024)", () => {
  const l = organizar([
    s("1", "/p/api", 1), s("2", "ssh://m1/p/api", 1), s("3", "ssh://m1/p/site", 0, { live: true }), s("4", "ssh://sumiu/x", 1), s("5", "/p/api", 0, { live: true }),
  ], base);
  const r = separarPorLugar(l, ["m2", "m1"], false);
  assert.deepEqual(r.map((x) => [x.maquina, x.ativas.map((y) => y.localId), x.grupos.map((g) => g.cwd)]), [
    [undefined, ["5"], ["/p/api"]], ["m2", [], []], ["m1", ["3"], ["ssh://m1/p/api"]], ["sumiu", [], ["ssh://sumiu/x"]],
  ]);
  assert.deepEqual(separarPorLugar(l, ["m2", "m1"], true).map((x) => x.maquina), [undefined, "m1", "sumiu"]);
});

test("sem máquina fica um lugar só; terminal aberto segura a seção (specs/024)", () => {
  assert.equal(separarPorLugar(organizar(lista, base), [], false).length, 1);
  assert.deepEqual(separarPorLugar({ ativas: [], grupos: [] }, [], false, ["m1"]).map((x) => x.maquina), [undefined, "m1"]);
  assert.deepEqual(separarPorLugar({ ativas: [], grupos: [] }, ["m1"], true), []);
});

test("número do próximo terminal reaproveita o que foi fechado", () => {
  assert.equal(proximoNumero([]), 1);
  assert.equal(proximoNumero([1, 3]), 2);
});

test("projeto com muita sessão mostra as recentes e a que está aberta (specs/029)", () => {
  const l = Array.from({ length: 20 }, (_, i) => ({ localId: `s${i}` }));
  const ids = (r: { linhas: { localId: string }[] }) => r.linhas.map((x) => x.localId);
  assert.deepEqual(ids(cortarLista(l, 5)), ["s0", "s1", "s2", "s3", "s4"]);
  assert.equal(cortarLista(l, 5).resto, 15);
  const com = cortarLista(l, 5, "s12");
  assert.deepEqual([ids(com).at(-1), com.linhas.length, com.resto], ["s12", 6, 14]);
  assert.equal(cortarLista(l, 5, "s2").linhas.length, 5);
  assert.deepEqual([cortarLista(l.slice(0, 6), 5).linhas.length, cortarLista(l.slice(0, 6), 5).resto], [6, 0]);
  assert.equal(cortarLista(l, Infinity).linhas.length, 20);
  assert.deepEqual(cortarLista([], 5), { linhas: [], resto: 0 });
});

test("faixas de tempo seguem o calendário", () => {
  const agora = new Date(2027, 0, 10, 1, 0).getTime();
  const em = (d: number, h: number) => faixaDeTempo(new Date(2027, 0, d, h).getTime(), agora);
  assert.equal(em(10, 0), "Hoje");
  assert.equal(em(11, 0), "Hoje"); // relógio adiantado
  assert.equal(em(9, 23), "Ontem");
  assert.equal(em(8, 23), "Últimos 7 dias");
  assert.equal(em(3, 12), "Últimos 30 dias");
  assert.equal(em(-25, 12), "Mais antigas");
});
