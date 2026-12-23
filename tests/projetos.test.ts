import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nomeInvalido, pastasRecentes, raizDoProjeto } from "../src/projeto-logic.ts";
import { organizar, type OpcoesLista } from "../src/sidebar-logic.ts";
import { comandosDoCommit } from "../src/commit-logic.ts";
import { somarAgy, totalTokens } from "../src/gasto-logic.ts";

const s = (localId: string, cwd: string, updatedMs: number) => ({ localId, cwd, title: localId, engine: "claude", updatedMs, live: false, status: "idle" });
const base: OpcoesLista = { busca: "", agente: "all", agora: 100, dias: 0, mostrarAntigas: false, fixados: [], escondidos: [] };

test("worktrees entram no projeto principal; projeto novo aparece vazio e no topo", () => {
  assert.equal(raizDoProjeto("/p/api.worktrees/x.worktrees/y"), "/p/api");
  assert.equal(raizDoProjeto("C:\\p\\api.worktrees\\x"), "C:\\p\\api");
  const r = organizar([s("1", "/p/api", 1), s("2", "/p/api.worktrees/login", 2)], { ...base, projetos: ["/p/estudo"] });
  assert.deepEqual(r.grupos.map((g) => [g.cwd, g.sessoes.map((x) => x.localId)]), [["/p/estudo", []], ["/p/api", ["2", "1"]]]);
  assert.equal(organizar([], { ...base, projetos: ["/p/estudo"], escondidos: ["/p/estudo"] }).grupos.length, 0);
});

test("nome de projeto e pastas recentes", () => {
  assert.ok(nomeInvalido("a/b"));
  assert.ok(nomeInvalido(".."));
  assert.equal(nomeInvalido("estudo api"), null);
  assert.deepEqual(pastasRecentes([s("1", "/a", 1), s("2", "/b.worktrees/z", 5)], ["/c", "/a"]), ["/b", "/a", "/c"]);
});

test("commit de arquivos escolhidos num repositório de verdade: o resto fica de fora", () => {
  const dir = mkdtempSync(join(tmpdir(), "koda-commit-"));
  const g = (...a: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir, encoding: "utf8" });
  try {
    g("init", "-q");
    for (const f of ["a.txt", "apagar.txt", "c.txt"]) writeFileSync(join(dir, f), "1\n");
    g("add", "-A"); g("commit", "-qm", "base");
    writeFileSync(join(dir, "a.txt"), "2\n"); writeFileSync(join(dir, "c.txt"), "2\n"); writeFileSync(join(dir, "novo [1].txt"), "x\n");
    unlinkSync(join(dir, "apagar.txt"));
    g("add", "c.txt"); // já preparado à mão, mas não marcado: não pode entrar
    for (const cmd of comandosDoCommit([{ path: "a.txt", status: "M" }, { path: "apagar.txt", status: "D" }, { path: "novo [1].txt", status: "?" }], "parte")) g(...cmd);
    assert.deepEqual(g("show", "--name-only", "--format=", "HEAD").trim().split("\n"), ["a.txt", "apagar.txt", "novo [1].txt"]);
    assert.equal(g("status", "--porcelain").trim(), "M  c.txt");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("agy informa o acumulado: conta só a diferença", () => {
  const um = somarAgy(undefined, { input_tokens: 9016, output_tokens: 12, cache_read_tokens: 0 });
  const dois = somarAgy(um, { input_tokens: 11298, output_tokens: 24, cache_read_tokens: 6822 });
  assert.equal(totalTokens(um), 9028);
  assert.equal(totalTokens(dois), 11298 + 24 + 6822);
  assert.equal(dois.ultimo!.tokens, 2282 + 12 + 6822);
});
