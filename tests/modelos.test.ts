import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoNegadoAgy, modelosAgy, modelosOpencode } from "../src/agents-logic.ts";

test("modelos do agy: lê id e nome, ignora o progresso", () => {
  const saida = "Fetching available models...\ngemini-helium-high\tGemini Helium (High)\r\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)\n\n";
  assert.deepEqual(modelosAgy(saida), [
    { id: "gemini-helium-high", label: "Gemini Helium (High)" },
    { id: "gemini-4-hydrogen-low", label: "Gemini Hydrogen (Low)" },
  ]);
  assert.deepEqual(modelosAgy("Error: not logged in"), []);
});

test("ação negada pelo agy vira aviso; sem negação, nada", () => {
  const aviso = avisoNegadoAgy([{ action: "command", display_name: "RunCommand" }, { action: "command", display_name: "RunCommand" }]);
  assert.match(aviso!, /negou sozinho: RunCommand\./);
  assert.equal(avisoNegadoAgy(undefined), undefined);
  assert.equal(avisoNegadoAgy([]), undefined);
});

test("modelos do opencode: provedor/modelo, sem o prefixo do próprio opencode", () => {
  assert.deepEqual(modelosOpencode("Carregando…\nopencode/big-pickle\nanthropic/claude-x\n"), [
    { id: "opencode/big-pickle", label: "big-pickle" }, { id: "anthropic/claude-x", label: "anthropic/claude-x" },
  ]);
});
