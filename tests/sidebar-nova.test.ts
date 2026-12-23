import { test } from "node:test";
import assert from "node:assert/strict";
import { organizar } from "../src/sidebar-logic.ts";

test("sessão recém-criada já aparece em Ativas, fora do projeto", () => {
  const s = { localId: "n", cwd: "/p/loja", title: "Nova sessão", engine: "claude", updatedMs: 1, live: false, status: "idle", nova: true };
  const r = organizar([s], { busca: "", agente: "all", agora: 1, dias: 7, mostrarAntigas: false, fixados: [], escondidos: ["/p/loja"] });
  assert.deepEqual(r.ativas.map((x) => x.localId), ["n"]);
  assert.equal(r.grupos.length, 0);
});
