import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore: script da esteira, sem tipos
import * as p from "../scripts/publicar-logic.mjs";

test("número da versão no canal Devel", () => {
  assert.equal(p.versaoDevel({ base: "0.2.2", execucao: "1", ultimaEstavel: "v0.2.2" }), "0.2.1001");
  assert.equal(p.versaoDevel({ base: "0.3.0", execucao: 42, ultimaDevel: "0.2.1041", ultimaEstavel: "0.3.0" }), "0.3.1042");
});

test("recusa número que não cresce", () => {
  // Lançou a 0.3.0 e a devel ainda diz 0.2.2.
  assert.throws(() => p.versaoDevel({ base: "0.2.2", execucao: 9, ultimaEstavel: "0.3.0" }), /não é maior/);
  assert.throws(() => p.versaoDevel({ base: "0.2.2", execucao: 9, ultimaDevel: "0.2.1009" }), /não é maior/);
  assert.throws(() => p.versaoDevel({ base: "0.2.2", execucao: "" }), /inválido/);
  assert.throws(() => p.versaoDevel({ base: "0.2.2", execucao: 70000 }), /inválido/);
});

test("versão estável vem da tag", () => {
  assert.equal(p.versaoEstavel({ base: "0.3.0", tag: "v0.3.0", ultimaEstavel: "v0.2.2" }), "0.3.0");
  assert.throws(() => p.versaoEstavel({ base: "0.2.2", tag: "v0.3.0" }), /não bate/);
  assert.throws(() => p.versaoEstavel({ base: "0.3.1000", tag: "v0.3.1000" }), /até 999/);
  assert.throws(() => p.versaoEstavel({ base: "0.3.0-beta", tag: "v0.3.0-beta" }), /inválida/);
  assert.ok(p.comparar("0.10.0", "0.9.9") > 0);
});

test("novidades do Devel", () => {
  assert.equal(p.secaoDevel("0.2.1001", ["fix: abre", "docs: spec", "docs(021): x", ""]), "## 0.2.1001\n\n- fix: abre");
  assert.match(p.secaoDevel("0.2.1001", ["docs: spec"]), /Ajustes internos/);
});

test("novidades do Estável descem um nível", () => {
  assert.equal(p.secaoEstavel("0.3.0", "# Koda v0.3.0\n\nTexto.\n\n## Correções\n\n- a\n"), "## 0.3.0\n\nTexto.\n\n### Correções\n\n- a");
});

test("junta até 10 versões, sem repetir", () => {
  let n = "";
  for (let i = 1; i <= 12; i++) n = p.juntarNovidades(p.secaoDevel(`0.2.${1000 + i}`, [`fix: ${i}`]), n);
  assert.equal(n.match(/^## /gm)?.length, 10);
  assert.ok(n.startsWith("## 0.2.1012\n") && n.endsWith("- fix: 3"));
  assert.equal(p.juntarNovidades("## 0.2.1012\n\n- novo", n).match(/0\.2\.1012/g)?.length, 1);
});

test("menção não avisa ninguém no GitHub", () => {
  assert.equal(p.semMencoes("sobe @types/node e a@b"), "sobe @\u200btypes/node e a@\u200bb");
});

const base = { versao: "0.2.1001", data: "2026-12-26T12:00:00Z", novidades: "n", repo: "eu/koda", tag: "devel-v0.2.1001" };

test("anúncio só com o que foi montado", () => {
  const a = p.montarAnuncio({ ...base, arquivos: [
    { nome: "Koda_0.2.1001_amd64.AppImage", assinatura: "abc\n" },
    { nome: "Koda-0.2.1001-1.x86_64.rpm", assinatura: "def" },
    { nome: "Koda_0.2.1001_aarch64.dmg" },
  ] });
  assert.deepEqual(Object.keys(a.platforms), ["linux-x86_64-appimage", "linux-x86_64-rpm"]);
  assert.deepEqual(a.platforms["linux-x86_64-appimage"], {
    url: "https://github.com/eu/koda/releases/download/devel-v0.2.1001/Koda_0.2.1001_amd64.AppImage", signature: "abc",
  });
  assert.equal(a.version, "0.2.1001");
});

test("anúncio recusa arquivo sem assinatura, de outra versão ou nenhum", () => {
  assert.throws(() => p.montarAnuncio({ ...base, arquivos: [{ nome: "Koda_0.2.1001_amd64.deb" }] }), /sem assinatura/);
  assert.throws(() => p.montarAnuncio({ ...base, arquivos: [{ nome: "Koda_0.2.2_amd64.deb", assinatura: "a" }] }), /não é da versão/);
  assert.throws(() => p.montarAnuncio({ ...base, arquivos: [] }), /nenhum instalador/);
});

test("reconhece cada instalador", () => {
  assert.equal(p.plataformaDe("Koda_0.3.0_x64-setup.exe"), "windows-x86_64-nsis");
  assert.equal(p.plataformaDe("Koda_0.3.0_x64_en-US.msi"), "windows-x86_64-msi");
  assert.equal(p.plataformaDe("Koda_0.3.0_amd64.deb"), "linux-x86_64-deb");
  assert.equal(p.plataformaDe("Koda_0.3.0_aarch64.app.tar.gz"), "darwin-aarch64-app");
  assert.equal(p.plataformaDe("Koda_0.3.0_x86_64.app.tar.gz"), "darwin-x86_64-app");
});

test("limpeza só pega versões antigas do Devel", () => {
  const devel = Array.from({ length: 12 }, (_, i) => `devel-v0.2.${1001 + i}`);
  const apagar = p.tagsParaApagar(["v0.2.2", "canal-devel", "devel-velha", ...devel]);
  assert.deepEqual(apagar, ["devel-v0.2.1002", "devel-v0.2.1001"]);
  assert.deepEqual(p.tagsParaApagar(["v0.1.0", "canal-devel"], 0), []);
});
