import { test } from "node:test";
import assert from "node:assert/strict";
import { separar, juntar, ehRemota, rebasear, lerTeste, tipoDoErro, validarAlvo, programaRemoto } from "../src/remote-logic.ts";

test("pasta remota: separar e juntar", () => {
  assert.deepEqual(separar("/home/eu/proj"), { path: "/home/eu/proj" });
  assert.deepEqual(separar("ssh://m1/home/u/meu projeto"), { machineId: "m1", path: "/home/u/meu projeto" });
  assert.deepEqual(separar("ssh://m1"), { machineId: "m1", path: "/" });
  assert.equal(juntar("m1", "/a/b"), "ssh://m1/a/b");
  assert.equal(juntar("m1", "a"), "ssh://m1/a");
  assert.equal(separar(juntar("m1", "/x y/z")).path, "/x y/z");
  assert.ok(ehRemota("ssh://m1/a") && !ehRemota("C:/Users/x"));
});

test("rebasear caminhos devolvidos pelo git", () => {
  assert.equal(rebasear("ssh://m1/home/u/p/src", "/home/u/p"), "ssh://m1/home/u/p");
  assert.equal(rebasear("/home/eu/p", "/home/eu/p"), "/home/eu/p");
  assert.equal(rebasear("ssh://m1/a", "ssh://m1/b"), "ssh://m1/b");
});

test("ler o teste da máquina ignorando lixo do shell interativo", () => {
  const out = [
    "Bem-vindo! tema carregado", "KODA_OS Linux 7.2.9-zen1-1-zen", "KODA_HOME /home/miguel-devel",
    "\u001b[32m>\u001b[0m", "KODA_PATH /home/miguel-devel/.local/bin:/usr/bin",
    "KODA_BIN claude /home/miguel-devel/.local/bin/claude", "KODA_BIN codex ", "KODA_BIN opencode /usr/bin/opencode",
  ].join("\r\n");
  const r = lerTeste(out)!;
  assert.equal(r.os, "Linux 7.2.9-zen1-1-zen");
  assert.equal(r.home, "/home/miguel-devel");
  assert.equal(r.path, "/home/miguel-devel/.local/bin:/usr/bin");
  assert.deepEqual(r.bins, { claude: "/home/miguel-devel/.local/bin/claude", opencode: "/usr/bin/opencode" });
  assert.equal(lerTeste("nada aqui"), null);
});

test("mensagens do ssh viram explicações", () => {
  assert.equal(tipoDoErro("ssh: connect to host 192.168.1.7 port 22: No route to host").tipo, "nao-respondeu");
  assert.equal(tipoDoErro("ssh: connect to host x port 22: Connection timed out").tipo, "nao-respondeu");
  assert.equal(tipoDoErro("ssh: Could not resolve hostname pc: Name or service not known").tipo, "nome-desconhecido");
  assert.equal(tipoDoErro("u@h: Permission denied (publickey,password).").tipo, "sem-chave");
  assert.equal(tipoDoErro("No ED25519 host key is known for h and you have requested strict checking.\r\nHost key verification failed.").tipo, "chave-desconhecida");
  assert.equal(tipoDoErro("@@@ WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED! @@@\nHost key verification failed.").tipo, "chave-mudou");
  assert.equal(tipoDoErro("algo estranho").tipo, "erro");
});

test("validar endereço", () => {
  assert.equal(validarAlvo("miguel-devel@192.168.1.3"), null);
  assert.equal(validarAlvo("pc3060"), null);
  assert.ok(validarAlvo(""));
  assert.ok(validarAlvo("-oProxyCommand=x"));
  assert.ok(validarAlvo("u@h x"));
});

test("programa na máquina remota", () => {
  const bins = { claude: "/home/u/.local/bin/claude" };
  assert.deepEqual(programaRemoto("claude", bins), { programa: "/home/u/.local/bin/claude", instalado: true });
  assert.deepEqual(programaRemoto("/home/eu/.local/bin/claude", bins), { programa: "/home/u/.local/bin/claude", instalado: true });
  assert.deepEqual(programaRemoto("C:\\npm\\opencode.cmd", bins), { programa: "opencode", instalado: false });
});
