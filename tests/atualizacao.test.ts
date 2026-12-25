import { test } from "node:test";
import assert from "node:assert/strict";
import {
  horaDeProcurar, INTERVALO_MS, mostrarAviso, novidadesDesde, ocupadas, porcentagem, reduzir, textoDaVerificacao,
  type Estado, type Evento, type Versao,
} from "../src/atualizacao-logic.ts";

const info = { versao: "0.2.1001", tipo: "appimage", modo: "app" as const };
const v: Versao = { versao: "0.2.1003", notas: "", pagina: "https://x" };
const passar = (evs: Evento[], e: Estado = { fase: "parado", info }) => evs.reduce(reduzir, e);
const achou: Evento[] = [{ t: "procurar" }, { t: "achou", versao: v, manual: false }];
const pronto: Evento[] = [...achou, { t: "baixar" }, { t: "baixou" }];

test("caminho direto: um clique até instalar", () => {
  assert.equal(passar(achou).fase, "disponivel");
  const b = passar([...achou, { t: "baixar" }, { t: "progresso", baixado: 50, total: 200 }]);
  assert.equal(b.fase, "baixando");
  assert.equal(porcentagem(b), 25);
  assert.equal(passar([...pronto, { t: "instalar" }]).fase, "instalando");
});

test("não instala o que não foi baixado", () => {
  assert.equal(passar([...achou, { t: "instalar" }]).fase, "disponivel");
  assert.equal(passar([...achou, { t: "baixar" }, { t: "instalar" }]).fase, "baixando");
});

test("ocupado espera, confirma e volta a esperar", () => {
  const e = passar([...pronto, { t: "esperar" }, { t: "confirmar", terminais: 2 }]);
  assert.equal(e.fase, "confirmar");
  assert.equal(e.terminais, 2);
  assert.equal(reduzir(e, { t: "esperar" }).fase, "esperando");
  assert.equal(reduzir(e, { t: "cancelar" }).fase, "disponivel");
  assert.equal(reduzir(e, { t: "cancelar" }).pronto, undefined);
});

test("instalando, nada interrompe", () => {
  const e = passar([...pronto, { t: "instalar" }]);
  for (const t of ["procurar", "esperar", "cancelar", "depois", "trocou-canal"] as const) assert.equal(reduzir(e, { t } as Evento).fase, "instalando");
  assert.equal(reduzir(e, { t: "falhou", erro: "x" }).fase, "erro");
});

test("Depois esconde só aquela versão", () => {
  const e = passar([...achou, { t: "depois" }]);
  assert.equal(mostrarAviso(e), false);
  assert.equal(mostrarAviso(passar(achou, e)), false);
  assert.equal(mostrarAviso(passar([{ t: "procurar" }, { t: "achou", versao: { ...v, versao: "0.2.1004" }, manual: false }], e)), true);
  assert.equal(mostrarAviso(passar([{ t: "procurar" }, { t: "achou", versao: v, manual: true }], e)), true);
});

test("falha automática fica em silêncio; manual mostra", () => {
  assert.equal(passar([{ t: "procurar" }, { t: "nao-procurou", erro: "x", manual: false }]).fase, "parado");
  assert.equal(passar([...achou, { t: "procurar" }, { t: "nao-procurou", erro: "x", manual: false }]).fase, "disponivel");
  const e = passar([{ t: "procurar" }, { t: "nao-procurou", erro: "sem internet", manual: true }]);
  assert.equal(textoDaVerificacao(e, 0), "sem internet");
  assert.equal(mostrarAviso(e), false);
});

test("trocar de canal descarta o que foi achado", () => {
  const e = passar([...pronto, { t: "esperar" }, { t: "trocou-canal" }]);
  assert.deepEqual([e.fase, e.achada, e.pronto], ["parado", undefined, undefined]);
});

test("o que conta como ocupado", () => {
  assert.equal(ocupadas([{ status: "idle" }, { status: "idle", fila: [] }, { status: "idle", prep: { estado: "falhou" } }]), 0);
  assert.equal(ocupadas([{ status: "running" }, { status: "waiting" }, { status: "idle", prep: { estado: "rodando" } }, { status: "idle", fila: [{} as any] }]), 4);
});

test("procura a cada 4 horas", () => {
  assert.equal(horaDeProcurar(0, INTERVALO_MS), true);
  assert.equal(horaDeProcurar(1000, 1000 + INTERVALO_MS - 1), false);
  assert.equal(horaDeProcurar(5000, 1000), true);
});

test("novidades só das versões que faltam", () => {
  const n = "## 0.2.1003\n\n- c\n\n## 0.2.1002\n\n- b\n\n## 0.2.1001\n\n- a";
  assert.equal(novidadesDesde(n, "0.2.1001"), "## 0.2.1003\n\n- c\n\n## 0.2.1002\n\n- b");
  assert.equal(novidadesDesde(n, "0.2.1003"), "");
  assert.equal(novidadesDesde("texto livre", "0.2.1"), "texto livre");
});

test("texto em Configurações", () => {
  assert.match(textoDaVerificacao({ fase: "parado", info: { ...info, tipo: "dev", modo: "nao" } }, 0), /desenvolvimento/);
  assert.match(textoDaVerificacao({ fase: "parado", info: { ...info, tipo: "solto", modo: "nao" } }, 0), /AppImage/);
  assert.match(textoDaVerificacao({ fase: "parado", info }, 1, 1 + 3 * 3600_000), /há 3 h/);
});
