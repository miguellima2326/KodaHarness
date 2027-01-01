import { test } from "node:test";
import assert from "node:assert/strict";
import { adiantar, devolver, editavel, entrou, fecharPedidos, proximaParaEntregar, temEntregue } from "../src/fila-logic.ts";

const m = (id: string, x: object = {}) => ({ id, mostrado: id, enviado: id, imagens: [], anexos: [], ...x });
const s = (x: object = {}) => ({ status: "running", live: true, filaAoVivo: true, updatedMs: 1, items: [], fila: [m("a"), m("b")], ...x }) as any;

test("entrega ao agente ocupado, na ordem", () => {
  assert.equal(proximaParaEntregar(s())?.id, "a");
  assert.equal(proximaParaEntregar(s({ fila: [m("a", { entregue: true }), m("b")] }))?.id, "b");
  assert.equal(proximaParaEntregar(s({ status: "waiting" }))?.id, "a");
  for (const x of [{ status: "idle" }, { live: false }, { filaAoVivo: undefined }, { reiniciar: true }, { fila: undefined }, { fila: [m("a", { entregue: true })] }])
    assert.equal(proximaParaEntregar(s(x)), undefined, JSON.stringify(x));
});

test("comando espera o fim do turno e segura as de trás", () => {
  assert.equal(proximaParaEntregar(s({ fila: [m("/clear"), m("b")] })), undefined);
});

test("mensagem lida entra na conversa; entre turnos abre um turno novo", () => {
  const meio = entrou(s({ sugestao: "x", turnStartMs: 5 }), "a", 9);
  assert.deepEqual(meio.fila.map((x: any) => x.id), ["b"]);
  assert.equal(meio.items.at(-1).text, "a");
  assert.equal(meio.turnStartMs, 5);
  assert.equal(meio.sugestao, undefined);
  const novo = entrou(s({ entreTurnos: true, turnStartMs: 5, ritmo: {} }), "a", 9);
  assert.deepEqual([novo.turnStartMs, novo.entreTurnos, novo.ritmo, novo.status], [9, undefined, undefined, "running"]);
  assert.equal(entrou(s({ status: "waiting" }), "a", 9).status, "waiting");
  const igual = s();
  assert.equal(entrou(igual, "zzz", 9), igual);
});

test("processo encerrado: o que não foi lido volta a esperar, com id novo", () => {
  const f = devolver([m("a", { entregue: true }), m("b")], () => "novo")!;
  assert.deepEqual(f.map((x) => [x.id, x.entregue, x.mostrado]), [["novo", undefined, "a"], ["b", undefined, "b"]]);
  assert.equal(devolver(undefined, () => ""), undefined);
  assert.equal(temEntregue({ fila: f }), false);
});

test("enviar agora passa à frente das que esperam, sem furar as entregues", () => {
  const f = adiantar([m("a", { entregue: true }), m("b"), m("c")], "c")!;
  assert.deepEqual(f.map((x) => [x.id, !!x.agora]), [["a", false], ["c", true], ["b", false]]);
  const entregues = [m("a", { entregue: true })];
  assert.equal(adiantar(entregues, "a"), entregues);
});

test("só volta à caixa o que é texto puro", () => {
  assert.equal(editavel([m("a"), m("b")])?.id, "b");
  for (const x of [{ resumo: "r" }, { imagens: [{}] }, { anexos: [{}] }, { enviado: "texto colado inteiro" }]) assert.equal(editavel([m("a", x)]), undefined);
  assert.equal(editavel(undefined), undefined);
});

test("interromper fecha os pedidos abertos", () => {
  const p = (id: string, resolved?: string) => ({ kind: "permission", requestId: id, toolName: "t", input: {}, canAlways: false, resolved }) as any;
  assert.deepEqual(fecharPedidos([p("1", "allow"), p("2")]).map((i: any) => i.resolved), ["allow", "deny"]);
  const nada = [p("1", "allow")];
  assert.equal(fecharPedidos(nada), nada);
});
