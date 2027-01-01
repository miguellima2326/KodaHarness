import { test } from "node:test";
import assert from "node:assert/strict";
import { comRecap, devePedirRecap, duracaoDoCache, economiaDeLimpar, ehResultadoDoRecap, gastoDoRecap, textoEconomia } from "../src/retorno-logic.ts";
import { somarClaude, vazio } from "../src/gasto-logic.ts";

const MIN = 60_000, T = 1_000_000_000;
const sessao = {
  engine: "claude", status: "idle", live: true, updatedMs: T, cacheMs: 60 * MIN,
  items: [{ kind: "user" }, { kind: "text" }, { kind: "user" }, { kind: "text" }], commands: [{ name: "recap" }],
} as any;
const pede = (x: object, min = 10, longe: number | undefined = T, uso = 10) => devePedirRecap({ ...sessao, ...x }, longe, uso, T + min * MIN);

test("pede o resumo com a pessoa longe e o cache quente", () => {
  assert.equal(pede({}), true);
  assert.equal(pede({}, 3), false);
  assert.equal(pede({}, 61), false);
  assert.equal(pede({ cacheMs: undefined }, 4.5), true);
  assert.equal(pede({ cacheMs: undefined }), false);
  assert.equal(devePedirRecap(sessao, undefined, 10, T + 10 * MIN), false);
  assert.equal(pede({}, 10, T + 9 * MIN), false);
});

test("não pede à toa", () => {
  for (const x of [{ engine: "codex" }, { live: false }, { status: "running" }, { status: "waiting" }, { recapPedido: true }, { recapDe: T }, { fila: [{}] }, { commands: [{ name: "clear" }] }, { commands: undefined }, { items: [{ kind: "user" }] }])
    assert.equal(pede(x), false, JSON.stringify(x));
  assert.equal(pede({ recapDe: T - 1 }), true);
  assert.equal(pede({}, 10, T, 95), false);
});

test("só o resultado sem turno é o do resumo", () => {
  assert.equal(ehResultadoDoRecap({ recapPedido: true }, { num_turns: 0 }), true);
  assert.equal(ehResultadoDoRecap({ recapPedido: true }, { num_turns: 2 }), false);
  assert.equal(ehResultadoDoRecap({}, { num_turns: 0 }), false);
});

test("guarda o resumo; falha ou atraso não aparecem", () => {
  const s = { ...sessao, recapPedido: true };
  assert.equal(comRecap(s, { result: " Falta o login. " }).recap, "Falta o login.");
  assert.equal(comRecap(s, { result: "x" }).recapPedido, undefined);
  for (const r of [{ result: "x", is_error: true }, { result: "Couldn't generate a recap. Run with --debug for details." }, { result: "" }, {}])
    assert.equal(comRecap(s, r).recap, undefined);
  const ocupado = comRecap({ ...s, status: "running" }, { result: "x" });
  assert.equal(ocupado.recap, undefined);
  assert.equal(ocupado.status, "running");
});

test("o resumo soma custo sem virar turno nem mudar o contexto", () => {
  const antes = { ...vazio(), turnos: 3, custo: 1, custoProcesso: 1, contexto: { usado: 150_000, janela: 200_000 }, ultimo: { tokens: 9 }, modelo: "opus" };
  const g = gastoDoRecap(antes, somarClaude(antes, { num_turns: 0, total_cost_usd: 1.25, usage: {}, modelUsage: { haiku: { outputTokens: 9, contextWindow: 1 } } }));
  assert.equal(g.custo, 1.25);
  assert.equal(g.turnos, 3);
  assert.deepEqual([g.contexto, g.ultimo, g.modelo], [antes.contexto, antes.ultimo, "opus"]);
});

test("duração do cache", () => {
  assert.equal(duracaoDoCache({ cache_creation: { ephemeral_1h_input_tokens: 5, ephemeral_5m_input_tokens: 0 } }), 60 * MIN);
  assert.equal(duracaoDoCache({ cache_creation: { ephemeral_5m_input_tokens: 5 } }, 60 * MIN), 5 * MIN);
  assert.equal(duracaoDoCache({}, 60 * MIN), 60 * MIN);
});

test("avisa de tarefa nova em conversa grande, ao voltar", () => {
  const g = (usado: number) => ({ ...vazio(), contexto: { usado, janela: 200_000 } });
  const s = { ...sessao, gasto: g(151_700) };
  assert.equal(economiaDeLimpar(s, T + 10 * MIN), undefined);
  assert.equal(economiaDeLimpar({ ...s, recap: "x" }, T + 10 * MIN), 151_700);
  assert.equal(economiaDeLimpar(s, T + 60 * MIN), 151_700);
  assert.equal(economiaDeLimpar({ ...s, engine: "opencode", cacheMs: undefined }, T + 61 * MIN), 151_700);
  assert.equal(economiaDeLimpar({ ...s, gasto: g(99_000) }, T + 99 * MIN), undefined);
  assert.equal(economiaDeLimpar({ ...s, status: "running" }, T + 99 * MIN), undefined);
  assert.equal(economiaDeLimpar({ ...s, gasto: undefined }, T + 99 * MIN), undefined);
  assert.equal(textoEconomia(151_700), "152 mil tokens");
});
