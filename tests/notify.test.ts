import { test } from "node:test";
import assert from "node:assert/strict";
import {
  prefsDe, resumo, descreverPermissao, montarAviso, classificar, deveAvisar, agrupar, pendencias, tituloJanela, PREFS_PADRAO,
  type Aviso,
} from "../src/notify-logic.ts";

test("preferências: quem desligou continua desligado", () => {
  assert.equal(prefsDe(false).ligado, false);
  assert.equal(prefsDe(undefined).ligado, true);
  assert.deepEqual({ ...prefsDe(true, { done: false }), ligado: undefined }, { ...PREFS_PADRAO, done: false, ligado: undefined });
});

test("resumo tira markdown, código e corta", () => {
  assert.equal(resumo("## Feito\n\n**Corrigi** o `teste` e rodei:\n```bash\npnpm test\n```\n- tudo [passando](http://x)"), "Feito Corrigi o teste e rodei: tudo passando");
  const r = resumo("palavra ".repeat(40), 50);
  assert.ok(r.length <= 50 && r.endsWith("…"), r);
  assert.equal(resumo(""), "");
});

test("permissão em linguagem simples", () => {
  assert.equal(descreverPermissao("Bash", { command: "pnpm test\necho oi" }), "quer rodar `pnpm test`");
  assert.equal(descreverPermissao("Edit", { file_path: "/a/b/App.tsx" }), "quer editar App.tsx");
  assert.equal(descreverPermissao("Write", { file_path: "C:\\x\\novo.md" }), "quer criar/gravar novo.md");
  assert.equal(descreverPermissao("WebFetch", { url: "https://docs.x.com" }), "quer abrir https://docs.x.com");
  assert.equal(descreverPermissao("mcp__neon__run_sql", {}), "quer usar run_sql (neon)");
  assert.equal(descreverPermissao("ExitPlanMode", {}), "quer que você aprove o plano");
  assert.equal(descreverPermissao("Run `ls -la`", {}), "pede permissão: Run `ls -la`");
  assert.equal(descreverPermissao(undefined, null), "pede permissão");
});

test("aviso com agente, projeto e conteúdo", () => {
  const d = montarAviso("s1", "Codex", "api", { kind: "done", text: "Corrigi o teste e rodei de novo, **tudo passando**." });
  assert.deepEqual([d.titulo, d.corpo], ["Codex · api terminou", "Corrigi o teste e rodei de novo, tudo passando."]);
  const p = montarAviso("s1", "Claude", "cockpit", { kind: "permission", tool: "Bash", input: { command: "pnpm test" } });
  assert.deepEqual([p.titulo, p.corpo], ["Claude · cockpit — esperando você", "Quer rodar `pnpm test`"]);
  const q = montarAviso("s1", "Claude", "site", classificar({ kind: "permission", tool: "AskUserQuestion", input: { questions: [{ question: "Qual banco usar?" }] } }));
  assert.deepEqual([q.tipo, q.titulo, q.corpo], ["question", "Claude · site — tem uma pergunta", "Qual banco usar?"]);
  const c = montarAviso("s1", "Claude", "x", { kind: "connection" }, "PC 3060");
  assert.match(c.corpo, /PC 3060/);
  assert.equal(montarAviso("s", "A", "p", { kind: "error" }).corpo, "A sessão terminou com erro.");
});

test("filtro: tipos, tarefa rápida, foco", () => {
  const p = prefsDe(true, { minSeconds: 30, done: true });
  assert.equal(deveAvisar("done", p, 10_000, false), false);
  assert.equal(deveAvisar("done", p, 40_000, false), true);
  assert.equal(deveAvisar("permission", p, 1_000, false), true);
  assert.equal(deveAvisar("permission", p, null, true), false);
  assert.equal(deveAvisar("done", prefsDe(true, { done: false }), 99_000, false), false);
  assert.equal(deveAvisar("question", prefsDe(false), null, false), false);
});

test("rajadas viram um aviso que abre a mais urgente", () => {
  const a = (localId: string, tipo: Aviso["tipo"], proj: string): Aviso => ({ localId, tipo, titulo: `Claude · ${proj} terminou`, corpo: "" });
  assert.equal(agrupar([a("1", "done", "x"), a("2", "done", "y")]).length, 2);
  assert.equal(agrupar([a("1", "done", "x"), a("1", "done", "x"), a("2", "done", "y")]).length, 2);
  const g = agrupar([a("1", "done", "api"), a("2", "permission", "site"), a("3", "done", "cockpit"), a("4", "done", "api")]);
  assert.equal(g.length, 1);
  assert.equal(g[0].localId, "2");
  assert.equal(g[0].titulo, "Koda · 1 sessão esperando você · 3 terminaram");
  assert.match(g[0].corpo, /api, site, cockpit/);
});

test("pendências e título", () => {
  assert.equal(pendencias([{ status: "waiting", unread: false }, { status: "idle", unread: true }, { status: "running", unread: false }]), 2);
  assert.equal(tituloJanela(2), "(2) Koda");
  assert.equal(tituloJanela(0), "Koda");
});
