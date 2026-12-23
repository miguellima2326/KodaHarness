import { test } from "node:test";
import assert from "node:assert/strict";
import { modelosAgy } from "../src/agents-logic.ts";

test("modelos do agy: lê id e nome, ignora o progresso", () => {
  const saida = "Fetching available models...\ngemini-helium-high\tGemini Helium (High)\r\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)\n\n";
  assert.deepEqual(modelosAgy(saida), [
    { id: "gemini-helium-high", label: "Gemini Helium (High)" },
    { id: "gemini-4-hydrogen-low", label: "Gemini Hydrogen (Low)" },
  ]);
  assert.deepEqual(modelosAgy("Error: not logged in"), []);
});
