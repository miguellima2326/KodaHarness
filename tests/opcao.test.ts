import { test } from "node:test";
import assert from "node:assert/strict";
import { comoAplicar } from "../src/opcao-logic.ts";

const claude = { restartOnOptionChange: true, modoAoVivo: true };

test("Claude: modo na hora; modelo e Sem travas reiniciam", () => {
  assert.equal(comoAplicar(claude, "permissionMode", "auto"), "na-hora");
  assert.equal(comoAplicar(claude, "permissionMode", "default"), "na-hora");
  assert.equal(comoAplicar(claude, "permissionMode", "bypassPermissions"), "reiniciar");
  assert.equal(comoAplicar(claude, "model", "opus"), "reiniciar");
});

test("outros agentes seguem o que declaram", () => {
  assert.equal(comoAplicar({ restartOnOptionChange: true }, "permissionMode", "plan"), "reiniciar");
  assert.equal(comoAplicar({ restartOnOptionChange: false }, "model", "x"), "na-hora");
});
