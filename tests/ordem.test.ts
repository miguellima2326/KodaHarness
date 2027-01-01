import { test } from "node:test";
import assert from "node:assert/strict";
import { guardarOrdem, lerOrdem, mover, ordenar } from "../src/ordem-logic.ts";

const s = (localId: string, remoteId?: string) => ({ localId, remoteId });
const ids = (l: { localId: string }[]) => l.map((x) => x.localId);

test("sem ordem guardada nada muda; com ordem, as novas ficam no topo", () => {
  const l = [s("a"), s("b"), s("c", "r")];
  assert.deepEqual(ids(ordenar(l, [])), ["a", "b", "c"]);
  assert.deepEqual(ids(ordenar(l, ["r", "a"])), ["b", "c", "a"]);
  assert.deepEqual(ids(ordenar(l, ["b", "c", "a"])), ["b", "c", "a"]);
});

test("mover conta a posição sem o próprio item e respeita os limites", () => {
  assert.deepEqual(mover(["a", "b", "c"], "a", 1), ["b", "a", "c"]);
  assert.deepEqual(mover(["a", "b", "c"], "c", -1), ["c", "a", "b"]);
  assert.deepEqual(mover(["a", "b", "c"], "a", 9), ["b", "c", "a"]);
});

test("guardar usa o id do agente, não repete e mantém as outras seções", () => {
  assert.deepEqual(guardarOrdem(["x", "a", "y"], [s("b"), s("a", "r")]), ["b", "r", "x", "y"]);
  assert.equal(guardarOrdem(["x", "y"], [s("a")], 2).length, 2);
});

test("ordem estragada no armazenamento vira lista vazia", () => {
  assert.deepEqual(lerOrdem("{"), []);
  assert.deepEqual(lerOrdem('{"a":1}'), []);
  assert.deepEqual(lerOrdem('["a",1]'), ["a"]);
});
