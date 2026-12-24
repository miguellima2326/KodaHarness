import { test } from "node:test";
import assert from "node:assert/strict";
import {
  situacao, comandoInstalar, comandoEntrar, agyLoginAntigo, mcpClaude, mcpCodex, mcpOpencode, mcpAgy,
  dividirComando, validarMcp, modelosClaude, comandoLoginMcp, addNoTerminal, linhaDeComando, argsAdd, argsRemover, chavesOpencode, lerEnv, lerSkill, lerSkills, ADAPTADOR_CODEX,
  type NovoServidorMcp,
} from "../src/agents-logic.ts";

const ok = (stdout: string, code = 0) => ({ code, stdout, stderr: "" });

test("situação: não instalado e Node ausente", () => {
  assert.equal(situacao("claude", { bin: null }).estado, "nao-instalado");
  assert.match(situacao("codex", { bin: null, npm: false }).detalhe, /Node/);
});

test("situação do Claude pelo auth status", () => {
  assert.deepEqual(situacao("claude", { bin: "/c", status: ok('{"loggedIn":true,"authMethod":"claude.ai"}') }), { estado: "pronto", detalhe: "assinatura do Claude" });
  assert.equal(situacao("claude", { bin: "/c", status: ok('{"loggedIn":false}', 1) }).estado, "falta-entrar");
  assert.equal(situacao("claude", { bin: "/c", status: ok("lixo") }).estado, "falta-entrar");
});

test("situação do Codex: adaptador, login", () => {
  assert.equal(situacao("codex", { bin: "/x", adaptador: null, status: ok("Logged in using ChatGPT") }).estado, "falta-adaptador");
  assert.deepEqual(situacao("codex", { bin: "/x", adaptador: "/a", status: ok("Logged in using ChatGPT") }), { estado: "pronto", detalhe: "conta ChatGPT" });
  assert.equal(situacao("codex", { bin: "/x", adaptador: "/a", status: ok("Not logged in", 1) }).estado, "falta-entrar");
  assert.equal(comandoInstalar("codex", false, { bin: "/x", adaptador: null }), ADAPTADOR_CODEX);
  assert.match(comandoInstalar("codex", false, { bin: null }), /@openai\/codex @agentclientprotocol\/codex-acp/);
});

test("situação do OpenCode: pronto mesmo sem conta", () => {
  assert.deepEqual(situacao("opencode", { bin: "/o", status: ok("No authenticated integrations") }), { estado: "pronto", detalhe: "sem conta: só os modelos grátis" });
  assert.equal(situacao("opencode", { bin: "/o", status: ok("● Anthropic  oauth") }).detalhe, "conta conectada");
});

test("situação do Antigravity: novo e antigo", () => {
  assert.equal(situacao("agy", { bin: "/a", status: ok("", 0) }).estado, "pronto");
  assert.equal(situacao("agy", { bin: "/a", status: ok("", 1) }).estado, "falta-entrar");
  const err = 'Error: unexpected argument "login".\nPrompts are read only from -p/--print';
  assert.ok(agyLoginAntigo(err));
  assert.equal(situacao("agy", { bin: "/a", loginAntigo: true }).estado, "pronto");
  assert.equal(comandoEntrar("agy", { bin: "/a", loginAntigo: true }), "agy");
  assert.equal(comandoEntrar("agy", { bin: "/a" }), "agy login");
});

test("receitas por sistema", () => {
  assert.match(comandoInstalar("claude", true), /^irm https:\/\/claude\.ai\/install\.ps1 \| iex$/);
  assert.match(comandoInstalar("agy", false), /antigravity\.google\/cli\/install\.sh/);
  assert.equal(comandoInstalar("opencode", true), "npm i -g opencode-ai");
});

test("MCP do Claude", () => {
  const l = mcpClaude("Checking MCP server health…\n\nclaude.ai Vercel: https://mcp.vercel.com - ✔ Connected\nclaude.ai HUB: https://h/mcp - ! Needs authentication\nlocal: npx -y x - ✗ Failed to connect\n");
  assert.equal(l.length, 3);
  assert.deepEqual([l[0].tom, l[0].estado, l[0].removivel, l[0].tipo], ["ok", "Conectado", false, "web"]);
  assert.deepEqual([l[1].tom, l[1].estado], ["warn", "Precisa de login"]);
  assert.deepEqual([l[2].tom, l[2].removivel, l[2].tipo], ["bad", true, "comando"]);
});

test("MCP do Claude: plugins sem endereço e pasta não confiável (saída real)", () => {
  const l = mcpClaude("plugin:neon:neon: https://mcp.neon.tech/mcp (HTTP) - ✔ Connected\nplugin:engineering:gmail:  (HTTP) - - Not configured\nrea: npx -y rea-agents@6.8.0 mcp - Not checked (folder not trusted; run `claude` here)\n");
  assert.deepEqual(l.map((s) => [s.nome, s.destino, s.estado, s.tom]), [
    ["plugin:neon:neon", "https://mcp.neon.tech/mcp", "Conectado", "ok"],
    ["plugin:engineering:gmail", "", "Não configurado", "idle"],
    ["rea", "npx -y rea-agents@6.8.0 mcp", "Não verificado (pasta não confiável)", "idle"],
  ]);
});

test("login de MCP e linha de comando", () => {
  const s = (nome: string) => ({ nome, tipo: "web" as const, destino: "", estado: "", tom: "warn" as const, removivel: true });
  assert.equal(comandoLoginMcp("codex", s("neon")), "codex mcp login neon");
  assert.equal(comandoLoginMcp("opencode", s("meu server")), "opencode mcp auth 'meu server'");
  assert.equal(comandoLoginMcp("claude", s("claude.ai HUB")), null);
  assert.equal(comandoLoginMcp("claude", s("plugin:figma:figma")), "claude");
  assert.equal(comandoLoginMcp("agy", s("x")), null);
  assert.ok(addNoTerminal("codex", { nome: "a", tipo: "web", comando: "", url: "https://x", env: {} }));
  assert.equal(linhaDeComando("codex", ["mcp", "add", "neon", "--url", "https://x/mcp?a=1&b"]), "codex mcp add neon --url 'https://x/mcp?a=1&b'");
});

test("MCP do Codex (JSON real)", () => {
  const j = JSON.stringify([
    { name: "neon", enabled: true, transport: { type: "streamable_http", url: "https://mcp.neon.tech/mcp" }, auth_status: "not_logged_in" },
    { name: "fs", enabled: true, transport: { type: "stdio", command: "npx", args: ["-y", "@m/fs"] }, auth_status: "unsupported" },
    { name: "off", enabled: false, transport: { type: "stdio", command: "x" } },
  ]);
  const l = mcpCodex(j);
  assert.deepEqual(l.map((s) => [s.nome, s.tipo, s.destino, s.estado, s.tom]), [
    ["neon", "web", "https://mcp.neon.tech/mcp", "Precisa de login", "warn"],
    ["fs", "comando", "npx -y @m/fs", "Configurado", "idle"],
    ["off", "comando", "x", "Desativado", "idle"],
  ]);
  assert.deepEqual(mcpCodex("erro"), []);
  assert.equal(mcpCodex("WARNING: proceeding, even though…\n" + j).length, 3);
});

test("MCP do OpenCode (texto real)", () => {
  const l = mcpOpencode("⚠  Neon  needs authentication\n✓  fs  connected\n");
  assert.deepEqual(l.map((s) => [s.nome, s.estado, s.tom]), [["Neon", "Precisa de login", "warn"], ["fs", "Conectado", "ok"]]);
  assert.deepEqual(mcpOpencode("No MCP servers configured"), []);
});

test("MCP do Antigravity (tabela real)", () => {
  const l = mcpAgy("NAME  TYPE  STATUS   COMMAND/URL\nNeon  http  enabled  https://mcp.neon.tech/mcp\nfs    stdio disabled npx -y @m/fs\n");
  assert.deepEqual(l.map((s) => [s.nome, s.estado, s.destino, s.tom]), [
    ["Neon", "Ativado", "https://mcp.neon.tech/mcp", "ok"],
    ["fs", "Desativado", "npx -y @m/fs", "idle"],
  ]);
  assert.deepEqual(mcpAgy("nada"), []);
});

test("dividir comando com aspas", () => {
  assert.deepEqual(dividirComando(`npx -y "@a/b c" --x='1 2' ""`), ["npx", "-y", "@a/b c", "--x=1 2", ""]);
});

test("argumentos de mcp add por agente", () => {
  const cmd: NovoServidorMcp = { nome: "fs", tipo: "comando", comando: "npx -y @m/fs /tmp", url: "", env: { TOKEN: "a b" } };
  const web: NovoServidorMcp = { nome: "neon", tipo: "web", comando: "", url: "https://mcp.neon.tech/mcp", env: {} };
  assert.deepEqual(argsAdd("claude", cmd), ["mcp", "add", "--scope", "user", "-e", "TOKEN=a b", "fs", "--", "npx", "-y", "@m/fs", "/tmp"]);
  assert.deepEqual(argsAdd("claude", web, "local"), ["mcp", "add", "--scope", "local", "--transport", "http", "neon", "https://mcp.neon.tech/mcp"]);
  assert.deepEqual(argsAdd("codex", cmd), ["mcp", "add", "fs", "--env", "TOKEN=a b", "--", "npx", "-y", "@m/fs", "/tmp"]);
  assert.deepEqual(argsAdd("codex", web), ["mcp", "add", "neon", "--url", "https://mcp.neon.tech/mcp"]);
  assert.deepEqual(argsAdd("opencode", cmd), ["mcp", "add", "--global", "--env", "TOKEN=a b", "fs", "--", "npx", "-y", "@m/fs", "/tmp"]);
  assert.deepEqual(argsAdd("opencode", web), ["mcp", "add", "--global", "--url", "https://mcp.neon.tech/mcp", "neon"]);
  assert.deepEqual(argsAdd("agy", cmd), ["mcp", "add", "-e", "TOKEN=a b", "fs", "--", "npx", "-y", "@m/fs", "/tmp"]);
  assert.deepEqual(argsAdd("agy", web), ["mcp", "add", "neon", "https://mcp.neon.tech/mcp"]);
  assert.equal(argsRemover("opencode", "x"), null);
  assert.deepEqual(argsRemover("codex", "x"), ["mcp", "remove", "x"]);
  assert.deepEqual(chavesOpencode("Neon"), [["mcp", "Neon"], ["mcp", "servers", "Neon"]]);
});

test("validação do novo servidor e variáveis", () => {
  assert.ok(validarMcp({ nome: "com espaço", tipo: "web", comando: "", url: "https://x", env: {} }));
  assert.ok(validarMcp({ nome: "a", tipo: "web", comando: "", url: "ftp://x", env: {} }));
  assert.equal(validarMcp({ nome: "a-b.c_1", tipo: "comando", comando: "npx x", url: "", env: {} }), null);
  assert.deepEqual(lerEnv("A=1\n  B = dois três \n# x\nruim"), { A: "1", B: "dois três" });
});

test("modelos do Claude com versões", () => {
  const l = modelosClaude([
    { value: "default", displayName: "Default (recommended)", description: "Sonnet 5.5 · Most efficient for simpler tasks" },
    { value: "opus", displayName: "Opus 5.6", description: "For complex work" },
    { value: "claude-opus-5-5", displayName: "Opus 5.5", description: "" },
    { nada: 1 },
  ]);
  assert.deepEqual(l.map((m) => [m.id, m.label]), [["default", "Padrão (Sonnet 5.5)"], ["opus", "Opus 5.6"], ["claude-opus-5-5", "Opus 5.5"]]);
  assert.deepEqual(modelosClaude(null), []);
});

test("skills do Antigravity", () => {
  const skill = `---\nname: automation\ndescription: "Guia para criar uma automação agendada."\nmetadata:\n  icon: schedule\n---\n# x`;
  assert.deepEqual(lerSkill(skill), { name: "automation", description: "Guia para criar uma automação agendada." });
  assert.equal(lerSkill("sem frontmatter"), null);
  const saida = `@@KODA_SKILL /p/.agents/skills/a/SKILL.md\n---\nname: run-workflow\ndescription: do projeto\n---\n@@KODA_SKILL /h/builtin/x/SKILL.md\n---\nname: run-workflow\ndescription: embutida\n---\n@@KODA_SKILL /h/b/SKILL.md\n---\nname: automation\n---\n`;
  assert.deepEqual(lerSkills(saida), [{ name: "automation", description: undefined }, { name: "run-workflow", description: "do projeto" }]);
});
