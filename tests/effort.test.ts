import { test } from "node:test";
import assert from "node:assert/strict";
import { lerComandoEffort } from "../src/effort-logic.ts";

test("nível válido vira comando (sem diferença de maiúsculas)", () => {
  assert.deepEqual(lerComandoEffort("/effort high"), { nivel: "high" });
  assert.deepEqual(lerComandoEffort("  /EFFORT  Max "), { nivel: "max" });
  assert.deepEqual(lerComandoEffort("/effort low"), { nivel: "low" });
});

test("padrao volta ao padrão do Claude Code", () => {
  assert.deepEqual(lerComandoEffort("/effort padrao"), { nivel: null });
  assert.deepEqual(lerComandoEffort("/effort padrão"), { nivel: null });
});

test("nível inválido, sem nível ou com texto extra dá erro e não vai ao Claude", () => {
  assert.ok("erro" in lerComandoEffort("/effort turbo")!);
  assert.ok("erro" in lerComandoEffort("/effort")!);
  assert.ok("erro" in lerComandoEffort("/effort high me explica isso")!);
});

test("texto comum, ou palavra que só começa com effort, não é comando", () => {
  assert.equal(lerComandoEffort("oi, /effort é bom"), null);
  assert.equal(lerComandoEffort("/efforts high"), null);
  assert.equal(lerComandoEffort("sem barra: effort high"), null);
});
