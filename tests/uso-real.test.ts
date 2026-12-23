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

test("painel: diz se é para aprovar, responder, se trabalha ou se terminou", () => {
  const base = { streaming: "", engine: "claude" as const, unread: false };
  const s = (localId: string, resto: object) => ({ ...base, localId, title: localId, status: "idle", items: [], ...resto });
  const l = linhasDoPainel([
    s("parada", {}),
    s("trab", { status: "running", items: [{ kind: "tool", id: "1", name: "Bash", input: { command: "npm test" } }], fila: [{}] }),
    s("perm", { status: "waiting", items: [{ kind: "permission", requestId: "1", toolName: "Bash", input: { command: "git push" }, canAlways: false }] }),
    s("perg", { status: "waiting", items: [{ kind: "permission", requestId: "2", toolName: "AskUserQuestion", input: { questions: [{ question: "Qual cor?", options: [] }] }, canAlways: false }] }),
    s("fim", { unread: true, items: [{ kind: "text", text: "Pronto, corrigi." }] }),
    s("falha", { unread: true, items: [{ kind: "notice", tone: "error", text: "caiu" }] }),
  ] as any);
  assert.deepEqual(l.map((x) => [x.id, x.estado, x.fazendo]), [
    ["perm", "aprovar", "git push"],
    ["perg", "responder", "Qual cor?"],
    ["falha", "erro", "caiu"],
    ["trab", "trabalhando", "rodando npm test · 1 na fila"],
    ["fim", "terminou", "Pronto, corrigi."],
  ]);
  assert.deepEqual(l[0].pedido, { requestId: "1", risco: null });
  const arriscado = linhasDoPainel([s("x", { status: "waiting", items: [{ kind: "permission", requestId: "9", toolName: "Bash", input: { command: "rm -rf build" }, canAlways: false }] })] as any);
  assert.equal(arriscado[0].fazendo, "rm -rf build");
  assert.ok(arriscado[0].pedido?.risco);
  assert.equal(atividade({ items: [], streaming: "" }), "pensando");
});
