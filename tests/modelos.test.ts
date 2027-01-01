import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoNegadoAgy, caminhoApiOpencode, comandosOpencode, modelosAgy, modelosOpencode } from "../src/agents-logic.ts";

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

test("comandos do opencode: comandos, compact e skills pelo id, sem repetir", () => {
  const cmds = JSON.stringify({ data: [{ name: "init", description: "cria o AGENTS.md" }, { name: "pdf" }] });
  const skills = JSON.stringify({ data: [{ id: "opencode", name: "OpenCode", description: "x".repeat(200) }, { id: "pdf", name: "PDF", description: "skill" }] });
  const lista = comandosOpencode(cmds, skills)!;
  assert.deepEqual(lista.map((c) => c.name), ["init", "pdf", "compact", "opencode"]);
  assert.equal(lista[0].description, "cria o AGENTS.md");
  assert.equal(lista[1].description, undefined);
  assert.equal(lista[3].description!.length, 138);
});

test("comandos do opencode: resposta que não é a lista vira null", () => {
  const vazio = JSON.stringify({ data: [] });
  assert.equal(comandosOpencode("<!doctype html>", vazio), null);
  assert.equal(comandosOpencode(vazio, '{"_tag":"LocationNotFoundError"}\nHTTP 404 Not Found'), null);
  assert.deepEqual(comandosOpencode(vazio, vazio)!.map((c) => c.name), ["compact"]);
});

test("a pasta vai codificada na consulta ao opencode", () => {
  assert.equal(caminhoApiOpencode("command", "/a b/ç&d"), "/api/command?location%5Bdirectory%5D=%2Fa%20b%2F%C3%A7%26d");
});
