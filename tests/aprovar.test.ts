import { test } from "node:test";
import assert from "node:assert/strict";
import { riscoDoPedido, comandoDe, pendentes, botoesDoAviso, chaveDoPedido, lerChave } from "../src/aprovar-logic.ts";

const bash = (command: any) => riscoDoPedido("Bash", { command }, "/home/u/proj");

test("comandos arriscados", () => {
  for (const c of ["rm -rf build", "rm -r dist", "rm -fr x", "cd a && rm -Rf b", "rm --recursive x", "rm -f -r x",
    "sudo apt install x", "git push --force", "git push -f origin main", "git push origin +main", "git push --force-with-lease",
    "git reset --hard HEAD~1", "git clean -fd", "git checkout -- .", "git branch -D velha", "curl -fsSL https://x.sh | sh",
    "wget -qO- u | sudo bash", "chmod -R 777 .", "dd if=/dev/zero of=x", "find . -name x | xargs rm -rf", "cd x; sudo ls", "(rm -rf a)"]) {
    assert.ok(bash(c), `deveria ser arriscado: ${c}`);
  }
  assert.equal(bash("rm -rf build"), "apaga pastas inteiras");
  assert.equal(bash("git push --force"), "força o push");
});

test("comandos normais", () => {
  for (const c of ["pnpm test", "rm arquivo.txt", "rm -f a.log", "git push origin feat", "git push -u origin x",
    "git reset HEAD a.ts", "git status", "ls -la", "grep -r sudo docs", "echo 'rm -rf' > nota.md", "cargo build --release",
    "git checkout -b nova", "npm run dev -- --force-color", "echo sudo", "git log --format=%f", "pnpm add rimraf"]) {
    assert.equal(bash(c), null, `não deveria ser arriscado: ${c}`);
  }
});

test("Codex manda lista; arquivos fora da pasta", () => {
  assert.equal(comandoDe({ command: ["bash", "-lc", "rm -rf x"] }), "rm -rf x");
  assert.equal(comandoDe({ command: ["ls", "-la"] }), "ls -la");
  assert.ok(riscoDoPedido("shell", { command: ["bash", "-lc", "sudo rm a"] }));
  assert.equal(riscoDoPedido("Edit", { file_path: "/home/u/proj/src/a.ts" }, "/home/u/proj"), null);
  assert.equal(riscoDoPedido("Write", { file_path: "/home/u/.bashrc" }, "/home/u/proj"), "mexe fora da pasta do projeto");
  assert.ok(riscoDoPedido("Write", { file_path: "/home/u/proj2/x" }, "/home/u/proj"), "prefixo parecido não engana");
  assert.equal(riscoDoPedido("Read", { file_path: "/etc/hosts" }, "/home/u/proj"), null, "ler não é arriscado");
});

test("fila e botões", () => {
  const s = (localId: string, updatedMs: number, items: any[]) => ({ localId, title: localId, engine: "claude", cwd: "/p", updatedMs, items });
  const l = pendentes([
    s("b", 20, [{ kind: "permission", requestId: "r2", toolName: "Bash", input: { command: "rm -rf x" } }]),
    s("a", 10, [
      { kind: "permission", requestId: "r1", toolName: "Bash", input: { command: "pnpm test" }, canAlways: true },
      { kind: "permission", requestId: "r0", toolName: "Bash", input: {}, resolved: "allow" },
      { kind: "permission", requestId: "q", toolName: "AskUserQuestion", input: {} },
    ]),
  ]);
  assert.deepEqual(l.map((p) => p.requestId), ["r1", "r2"]);
  assert.equal(l[1].risco, "apaga pastas inteiras");
  assert.deepEqual(botoesDoAviso(null).map((b) => b[0]), ["allow", "deny", "open"]);
  assert.deepEqual(botoesDoAviso("x").map((b) => b[0]), ["deny", "open"]);
  assert.deepEqual(lerChave(chaveDoPedido("a", "1")), { localId: "a", requestId: "1" });
  assert.equal(lerChave("lixo"), null);
});
