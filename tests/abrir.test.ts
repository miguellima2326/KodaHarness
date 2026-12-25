import { test } from "node:test";
import assert from "node:assert/strict";
import { destinoDoLink, enderecoNoMarkdown } from "../src/abrir-logic.ts";

const arq = (caminho: string, local = true) => ({ tipo: "arquivo", caminho, local });

test("site, e-mail e telefone abrem fora; âncora fica na página", () => {
  assert.deepEqual(destinoDoLink("https://x.dev/a?b=1#c"), { tipo: "fora", alvo: "https://x.dev/a?b=1#c" });
  assert.deepEqual(destinoDoLink("http://localhost:3000"), { tipo: "fora", alvo: "http://localhost:3000" });
  assert.equal(destinoDoLink("mailto:a@b.c").tipo, "fora");
  assert.equal(destinoDoLink("#nota-1").tipo, "pagina");
});

test("site escrito sem https também abre fora", () => {
  for (const s of ["github.com/tauri-apps/tauri", "youtu.be/abc?t=1", "www.youtube.com", "www.youtube.com/watch?v=a", "gist.github.com/x"])
    assert.deepEqual(destinoDoLink(s, "/p"), { tipo: "fora", alvo: `https://${s}` });
  for (const s of ["src/App.tsx", "README.md", "site.com", "src/github.com/x.ts", "docs.v2/guia.md"]) assert.equal(destinoDoLink(s, "/p").tipo, "arquivo", s);
});

test("link de arquivo vira caminho completo, sem linha nem âncora", () => {
  assert.deepEqual(destinoDoLink("src/App.tsx#L42", "/p/app"), arq("/p/app/src/App.tsx"));
  assert.deepEqual(destinoDoLink("./a%20b.md", "/p/app/"), arq("/p/app/a b.md"));
  assert.deepEqual(destinoDoLink("App.tsx:42:7", "/p"), arq("/p/App.tsx"));
  assert.deepEqual(destinoDoLink("/p/x.ts:12", "/q"), arq("/p/x.ts"));
  assert.deepEqual(destinoDoLink("file:///p/x.md", "/q"), arq("/p/x.md"));
  assert.deepEqual(destinoDoLink("C:\\p\\x.md:3", "D:\\q"), arq("C:\\p\\x.md"));
  assert.deepEqual(destinoDoLink("file:///C:/p/x.md"), arq("C:/p/x.md"));
});

test("arquivo de outra máquina não é local; sem pasta, fica como veio", () => {
  assert.deepEqual(destinoDoLink("README.md", "ssh://m1/home/eu/p"), arq("/home/eu/p/README.md", false));
  assert.deepEqual(destinoDoLink("README.md"), arq("README.md", false));
});

test("outros protocolos e link vazio não fazem nada", () => {
  for (const h of ["javascript:alert(1)", "data:text/html,x", "tauri://localhost/", "", null]) assert.equal(destinoDoLink(h).tipo, "nada", String(h));
});

test("o markdown guarda o endereço de arquivo e apaga o perigoso", () => {
  assert.equal(enderecoNoMarkdown("file:///p/x.md"), "file:///p/x.md");
  assert.equal(enderecoNoMarkdown("App.tsx:42"), "App.tsx:42");
  assert.equal(enderecoNoMarkdown("https://x.dev"), "https://x.dev");
  assert.equal(enderecoNoMarkdown("javascript:alert(1)"), "");
});
