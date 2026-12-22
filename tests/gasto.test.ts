import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compactou, somarClaude, novoProcesso, usoAcp, promptAcp, codexInfo, fmtTokens, fmtCusto, pctContexto, resumoGasto, temDados,
  registrar, visao, podar, totalTokens, type Gasto,
} from "../src/gasto-logic.ts";

// Três turnos reais do Claude no mesmo processo: custo e modelUsage acumulados, usage por turno.
const turno = (total: number, out: number, cache: number, mOut: number) => ({
  total_cost_usd: total,
  usage: { input_tokens: 2, output_tokens: out, cache_read_input_tokens: cache, cache_creation_input_tokens: 0, iterations: [{ input_tokens: 2, output_tokens: out, cache_read_input_tokens: cache, cache_creation_input_tokens: 0 }] },
  modelUsage: { "claude-haiku-5-5": { outputTokens: mOut, costUSD: total, contextWindow: 1000000 } },
});

test("Claude: custo acumulado vira soma por diferença; tokens por turno", () => {
  let g: Gasto | undefined;
  g = somarClaude(g, turno(0.000258, 3, 25642, 3), 1);
  g = somarClaude(g, turno(0.001972, 58, 25652, 61), 2);
  g = somarClaude(g, turno(0.005487, 3, 32794, 64), 3);
  assert.equal(g.turnos, 3);
  assert.equal(g.saida, 64);
  assert.equal(g.cacheLido, 25642 + 25652 + 32794);
  assert.ok(Math.abs(g.custo! - 0.005487) < 1e-12, "soma = último acumulado do processo");
  assert.ok(Math.abs(g.ultimo!.custo! - (0.005487 - 0.001972)) < 1e-12);
  assert.equal(g.modelo, "claude-haiku-5-5");
  assert.deepEqual(g.contexto, { usado: 2 + 32794 + 3, janela: 1000000 });
  // Processo novo (sessão retomada): o acumulado recomeça do zero e soma por cima.
  g = novoProcesso(g)!;
  g = somarClaude(g, turno(0.001, 3, 30000, 3), 4);
  assert.ok(Math.abs(g.custo! - 0.006487) < 1e-12);
  // Sem aviso de processo novo, um total menor também é tratado como recomeço.
  g = somarClaude(g, turno(0.0005, 3, 30000, 3), 5);
  assert.ok(Math.abs(g.custo! - 0.006987) < 1e-12);
});

test("Claude: contexto depois de /compact", () => {
  let g = somarClaude(undefined, turno(0.0028, 3, 25642, 3));
  g = compactou(g, { trigger: "manual", pre_tokens: 25649, post_tokens: 9374 })!;
  assert.equal(g.contexto!.usado, 9374);
  g = somarClaude(g, turno(0.0036, 300, 25649, 303));
  assert.equal(g.contexto!.usado, 9374, "o resultado do /compact não volta o contexto antigo");
  assert.equal(g.posCompact, undefined);
  g = somarClaude(g, turno(0.004, 3, 9400, 306));
  assert.equal(g.contexto!.usado, 2 + 9400 + 3);
  assert.equal(compactou(undefined, { post_tokens: 1 }), undefined);
});

test("ACP e Codex", () => {
  let g = usoAcp(undefined, { used: 53000, size: 200000, cost: { amount: 0.12, currency: "USD" } });
  g = usoAcp(g, { used: 61000, size: 200000, cost: { amount: 0.15, currency: "USD" } });
  assert.equal(g.custo, 0.15, "custo do ACP já é acumulado");
  assert.equal(pctContexto(g), 31);
  assert.equal(usoAcp(undefined, { used: 1, size: 10, cost: { amount: 3, currency: "EUR" } }).custo, undefined, "só dólar");
  g = promptAcp(g, { inputTokens: 1000, outputTokens: 200, cachedReadTokens: 5000, thoughtTokens: 50, totalTokens: 6250 });
  assert.deepEqual([g.entrada, g.saida, g.cacheLido, g.raciocinio, g.turnos, g.ultimo!.tokens], [1000, 200, 5000, 50, 1, 6250]);
  assert.equal(promptAcp(undefined, undefined).turnos, 1);
  // Linha real do histórico do Codex.
  const info = { total_token_usage: { input_tokens: 3896141, cached_input_tokens: 3753600, cache_write_input_tokens: 0, output_tokens: 16227, reasoning_output_tokens: 9794, total_tokens: 3912368 },
    last_token_usage: { input_tokens: 149558, cached_input_tokens: 148864, output_tokens: 28, total_tokens: 149586 }, model_context_window: 258400 };
  const c = codexInfo(undefined, info)!;
  assert.equal(totalTokens(c), 3912368);
  assert.equal(c.custo, undefined);
  assert.equal(pctContexto(c), 58);
  assert.equal(codexInfo(undefined, {}), undefined);
});

test("textos", () => {
  assert.equal(fmtTokens(950), "950");
  assert.equal(fmtTokens(1500), "1,5 mil");
  assert.equal(fmtTokens(12345), "12 mil");
  assert.equal(fmtTokens(3912368), "3,9 mi");
  assert.equal(fmtTokens(2000000), "2 mi");
  assert.equal(fmtCusto(0.42), "US$ 0,42");
  assert.equal(fmtCusto(0.004), "< US$ 0,01");
  assert.equal(fmtCusto(0), "US$ 0,00");
  assert.equal(resumoGasto(undefined), "");
  assert.ok(!temDados({ entrada: 0, saida: 0, cacheLido: 0, cacheCriado: 0, raciocinio: 0, turnos: 0, em: 0 }));
  const g = somarClaude(undefined, turno(0.42, 1000, 50000, 1000));
  assert.equal(resumoGasto(g), "51 mil tokens · US$ 0,42 · contexto 5%");
});

test("registro diário e visão", () => {
  const agora = new Date(2026, 11, 22, 15).getTime();
  const ontem = agora - 86400000;
  const a = somarClaude(undefined, turno(0.10, 100, 1000, 100));
  const b = somarClaude(a, turno(0.25, 100, 1000, 200));
  let reg = registrar({}, undefined, a, { agente: "claude", projeto: "/p/loja", sessao: "s1", agora: ontem });
  reg = registrar(reg, a, b, { agente: "claude", projeto: "/p/loja", sessao: "s1", agora });
  reg = registrar(reg, undefined, codexInfo(undefined, { total_token_usage: { input_tokens: 500, output_tokens: 20 } })!, { agente: "codex", projeto: "/p/api", sessao: "s2", agora });
  assert.equal(registrar(reg, b, b, { agente: "claude", projeto: "/p/loja", sessao: "s1", agora }), reg, "sem diferença, nada muda");
  const v = visao(reg, 7, agora);
  assert.ok(Math.abs(v.porAgente.claude.custo - 0.25) < 1e-12);
  assert.equal(v.porAgente.codex.temCusto, false);
  assert.equal(v.porProjeto["/p/api"].tokens, 520);
  assert.equal(v.porDia.length, 7);
  assert.equal(v.porDia[6].dia, "2026-12-22");
  assert.ok(Math.abs(v.porDia[5].custo - 0.10) < 1e-12);
  assert.equal(visao(reg, 1, agora).porAgente.claude.tokens, totalTokens(b) - totalTokens(a));
  assert.deepEqual(Object.keys(podar(reg, 0, agora)).map((k) => k.split("|")[0]), ["2026-12-22", "2026-12-22"]);
});
