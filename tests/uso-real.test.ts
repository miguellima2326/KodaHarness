import { test } from "node:test";
import assert from "node:assert/strict";
import { ehColagemGrande, expandir, marcadorDe, mencao, mimeDeImagem, montarEnvio, vazio } from "../src/envio-logic.ts";
import { lerMarcas, marcaDe, marcar } from "../src/sessoes-logic.ts";
import { atividade, linhasDoPainel } from "../src/painel-logic.ts";

test("colagem: só abrevia texto grande e expande no envio", () => {
  assert.equal(ehColagemGrande("uma\nduas"), false);
  assert.equal(ehColagemGrande("1\n2\n3\n4\n5"), true);
  assert.equal(ehColagemGrande("x".repeat(500)), true);
  const c = { n: 1, texto: "a\nb\nc\nd\ne" };
  assert.equal(marcadorDe(c), "[Texto colado #1 · 5 linhas]");
  assert.equal(expandir(`veja ${marcadorDe(c)} ok`, [c]), "veja a\nb\nc\nd\ne ok");
  assert.equal(expandir("apagou o marcador", [c]), "apagou o marcador");
});

test("envio: imagem vai como imagem; arquivo vai pelo caminho", () => {
  assert.equal(mimeDeImagem("Print.PNG"), "image/png");
  assert.equal(mimeDeImagem("nota.md"), undefined);
  assert.equal(mencao("C:\\Meus Docs\\a.md"), '@"C:\\Meus Docs\\a.md"');
  const r = {
    texto: "olhe", colados: [],
    anexos: [
      { id: "1", nome: "p.png", tipo: "imagem" as const, caminho: "/tmp/p.png", mime: "image/png", dados: "AAA" },
      { id: "2", nome: "a.md", tipo: "arquivo" as const, caminho: "/x/a.md" },
    ],
  };
  const claude = montarEnvio(r, true);
  assert.deepEqual(claude.imagens, [{ mime: "image/png", dados: "AAA" }]);
  assert.equal(claude.enviado, "olhe\n\n@/x/a.md");
  assert.equal(claude.mostrado, "olhe");
  const outro = montarEnvio(r, false);
  assert.equal(outro.imagens.length, 0);
  assert.equal(outro.enviado, "olhe\n\n@/tmp/p.png\n@/x/a.md");
  assert.equal(vazio({ texto: "  ", colados: [], anexos: [] }), true);
  assert.equal(vazio({ texto: "", colados: [], anexos: [r.anexos[1]] }), false);
});

test("nome e cor: valem pelo id do agente e somem quando vazios", () => {
  let m = marcar({}, { localId: "l", remoteId: "r" }, { nome: " Produção ", cor: "#f26d6d" });
  assert.deepEqual(marcaDe(m, { localId: "r", remoteId: "r" }), { nome: "Produção", cor: "#f26d6d" });
  m = marcar(m, { localId: "l", remoteId: "r" }, { nome: "" });
  assert.deepEqual(m, {});
  assert.deepEqual(lerMarcas("lixo"), {});
});

test("painel: só quem trabalha ou espera, com o que faz agora", () => {
  const base = { streaming: "", engine: "claude" as const };
  const rodando = { ...base, localId: "a", title: "B", status: "running" as const, items: [{ kind: "tool" as const, id: "1", name: "Bash", input: { command: "npm test" } }] };
  const esperando = { ...base, localId: "b", title: "Z", status: "waiting" as const, items: [{ kind: "permission" as const, requestId: "1", toolName: "Bash", input: {}, canAlways: false }] };
  const parada = { ...base, localId: "c", title: "C", status: "idle" as const, items: [] };
  const l = linhasDoPainel([rodando, parada, esperando] as any);
  assert.deepEqual(l.map((x) => x.id), ["b", "a"]);
  assert.equal(l[0].fazendo, "esperando permissão: Bash");
  assert.equal(l[1].fazendo, "rodando npm test");
  assert.equal(atividade({ items: [], status: "running", streaming: "" }), "pensando");
});
