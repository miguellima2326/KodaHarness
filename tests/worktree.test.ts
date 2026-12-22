import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sugerir, caminhoValido, lerArquivoRepo, paraArquivoRepo, escolher, portaPara, comandoComPorta,
  comMarcador, lerMarcador, urlsLocais, urlParaAbrir, hostDoAlvo,
} from "../src/worktree-logic.ts";

test("sugestão pelo arquivo de travamento e scripts", () => {
  const pj = JSON.stringify({ scripts: { dev: "vite", build: "vite build" } });
  assert.deepEqual(sugerir(["package.json", "pnpm-lock.yaml"], pj), { copiar: [".env*"], preparar: "pnpm install", rodar: "pnpm dev --port $KODA_PORT", limpar: "" });
  const next = JSON.stringify({ scripts: { dev: "next dev" } });
  assert.equal(sugerir(["package.json", "pnpm-lock.yaml"], next).rodar, "pnpm dev", "Next lê PORT sozinho");
  assert.equal(sugerir(["package.json", "pnpm-lock.yaml"], pj, true).rodar, "pnpm dev --port $env:KODA_PORT");
  assert.equal(sugerir(["package.json", "package-lock.json"], JSON.stringify({ scripts: { start: "node ." } })).rodar, "npm start");
  assert.equal(sugerir(["package.json", "package-lock.json"], pj).rodar, "npm run dev -- --port $KODA_PORT");
  assert.equal(sugerir(["bun.lock", "package.json"], next).rodar, "bun run dev");
  assert.equal(sugerir(["yarn.lock"], "{}").rodar, "");
  assert.equal(sugerir(["uv.lock", "pyproject.toml"]).preparar, "uv sync");
  assert.match(sugerir(["requirements.txt"]).preparar, /venv/);
  assert.match(sugerir(["requirements.txt"], undefined, true).preparar, /Scripts\\pip/);
  assert.equal(sugerir(["Cargo.toml"]).preparar, "cargo fetch");
  assert.equal(sugerir(["README.md"]).preparar, "");
});

test("caminhos a copiar ficam dentro do repositório", () => {
  for (const ok of [".env*", "apps/web/.env.local", "config/*.json"]) assert.ok(caminhoValido(ok), ok);
  for (const ruim of ["../.env", "/etc/passwd", "C:\\x", "a//b", "a/../b", "$(rm)", "a b", ""]) assert.ok(!caminhoValido(ruim), ruim);
});

test("arquivo do repositório e prioridade", () => {
  const r = lerArquivoRepo('{"copiar":[".env","../x"],"preparar":"pnpm i","rodar":"pnpm dev"}')!;
  assert.deepEqual(r, { copiar: [".env"], preparar: "pnpm i", rodar: "pnpm dev", limpar: "" });
  assert.deepEqual(lerArquivoRepo('{"copy":[".env"],"setup":"npm ci"}'), { copiar: [".env"], preparar: "npm ci", rodar: "", limpar: "" });
  assert.equal(lerArquivoRepo("lixo"), null);
  assert.deepEqual(lerArquivoRepo(paraArquivoRepo(r)), r);
  const sug = sugerir(["package.json"]);
  const koda = { ...sug, preparar: "npm i --silent" };
  assert.equal(escolher(r, koda, sug).origem, "repositorio");
  assert.equal(escolher(null, koda, sug).prep.preparar, "npm i --silent");
  assert.equal(escolher(null, undefined, sug).origem, "sugerida");
});

test("porta estável e livre por worktree", () => {
  let m: Record<string, number> = {};
  const a = portaPara("/r.worktrees/a", m); m = a.mapa;
  const b = portaPara("/r.worktrees/b", m); m = b.mapa;
  assert.deepEqual([a.porta, b.porta], [4100, 4110]);
  assert.equal(portaPara("/r.worktrees/a", m).porta, 4100);
  delete m["/r.worktrees/a"];
  assert.equal(portaPara("/c", m).porta, 4100);
  assert.equal(comandoComPorta("pnpm dev", 4110, false), "export PORT=4110 KODA_PORT=4110; pnpm dev");
  assert.equal(comandoComPorta("pnpm dev", 4110, true), "$env:PORT=4110; $env:KODA_PORT=4110; pnpm dev");
});

test("marcador de fim e endereços na saída", () => {
  const cmd = comMarcador("pnpm install", "p1", false);
  assert.equal(cmd, 'pnpm install; echo "[koda:p1] terminou com código $?"');
  assert.equal(lerMarcador(`$ ${cmd}\r\n…\r\n`, "p1"), null, "o eco do comando não conta");
  assert.equal(lerMarcador("Done\r\n\x1b[32m[koda:p1] terminou com código 0\x1b[0m\r\n", "p1"), 0);
  assert.equal(lerMarcador("[koda:p1] terminou com código 1", "p1"), 1);
  assert.equal(lerMarcador("[koda:p2] terminou com código 0", "p1"), null);
  assert.match(comMarcador("x", "m", true), /if \(\$\?\)/);
  const out = "  \x1b[32m➜\x1b[39m  Local:   \x1b[36mhttp://localhost:\x1b[1m5173\x1b[22m/\x1b[39m\n  Network: http://0.0.0.0:4110/app. ";
  assert.deepEqual(urlsLocais(out), ["http://localhost:5173/", "http://localhost:4110/app"]);
  assert.equal(urlParaAbrir("http://localhost:4110/", "192.168.1.3"), "http://192.168.1.3:4110/");
  assert.equal(hostDoAlvo("miguel-devel@192.168.1.3:2222"), "192.168.1.3");
});
