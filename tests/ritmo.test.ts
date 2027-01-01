import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtVelocidade, ritmoAcp, ritmoClaude, velocidadeAoVivo, velocidadeClaude, velocidadeDoTurno, type Ritmo } from "../src/ritmo-logic.ts";
import { comVelocidade, resumoGasto, vazio } from "../src/gasto-logic.ts";

const ev = (event: object, extra = {}) => ({ type: "stream_event", event, ...extra });
const texto = (n: number) => ev({ type: "content_block_delta", delta: { type: "text_delta", text: "x".repeat(n) } });
const fim = (t: number) => ev({ type: "message_delta", usage: { output_tokens: t } });
const passar = (f: (r: Ritmo | undefined, m: any, t: number) => Ritmo | undefined, passos: [number, any][]) =>
  passos.reduce<Ritmo | undefined>((r, [t, m]) => f(r, m, t), undefined);

test("Claude: soma as mensagens e deixa a ferramenta de fora", () => {
  const r = passar(ritmoClaude, [
    [1000, ev({ type: "message_start" })], [2000, fim(100)],
    [9000, ev({ type: "message_start" })], [9500, texto(40)], [11000, fim(200)],
  ]);
  assert.equal(velocidadeClaude(r), 100);
});

test("Claude: subagente não conta e turno interrompido usa só o que fechou", () => {
  const sub = { parent_tool_use_id: "t1" };
  const r = passar(ritmoClaude, [
    [0, ev({ type: "message_start" })], [500, ev({ type: "message_delta", usage: { output_tokens: 9999 } }, sub)], [2000, fim(100)],
    [3000, ev({ type: "message_start" })], [8000, texto(40)],
  ]);
  assert.equal(velocidadeClaude(r), 50);
  assert.equal(velocidadeClaude(undefined), undefined);
});

test("ao vivo: estima pelo texto e pelo raciocínio, depois do primeiro segundo", () => {
  const comeco: [number, any][] = [[0, ev({ type: "message_start" })], [500, texto(80)]];
  assert.equal(velocidadeAoVivo(passar(ritmoClaude, comeco)), undefined);
  const r = passar(ritmoClaude, [...comeco, [1000, { type: "system", subtype: "thinking_tokens", estimated_tokens_delta: 60 }], [2000, texto(80)]]);
  assert.equal(velocidadeAoVivo(r), 50);
  assert.equal(velocidadeAoVivo(undefined), undefined);
});

test("ACP: turno gravado do OpenCode com Qwen (ferramenta e permissão no meio)", () => {
  const u = (sessionUpdate: string, x = {}) => ({ sessionUpdate, ...x });
  const t = (n: number) => ({ content: { type: "text", text: "x".repeat(n) } });
  const r = passar(ritmoAcp, [
    [102740, u("agent_thought_chunk", t(8))], [107600, u("agent_thought_chunk", t(422))],
    [108030, u("tool_call", { status: "pending" })], [110550, u("tool_call_update", { status: "in_progress" })],
    [110700, u("tool_call_update", { status: "in_progress" })], [114790, u("tool_call_update", { status: "completed" })],
    [115180, u("agent_thought_chunk", t(147))], [116370, u("agent_message_chunk", t(35))], [129490, u("agent_message_chunk", t(1900))],
    [129510, u("usage_update")],
  ]);
  assert.equal(Math.round(velocidadeDoTurno(r, 650)!), 29);
  assert.ok(Math.abs(velocidadeAoVivo(r)! - 29) < 2);
});

test("ACP: ferramenta sem aviso de início não conta a execução", () => {
  const r = passar(ritmoAcp, [
    [0, { sessionUpdate: "agent_message_chunk", content: { text: "a" } }], [1000, { sessionUpdate: "tool_call", status: "pending" }],
    [60000, { sessionUpdate: "tool_call_update", status: "completed" }],
  ]);
  assert.equal(velocidadeDoTurno(r, 30), 30);
});

test("sem tokens ou curto demais não há medida, e a anterior fica", () => {
  const r: Ritmo = { ultimo: 0, ativo: 400, tokens: 0, letras: 0 };
  assert.equal(velocidadeDoTurno(r, 100), undefined);
  assert.equal(velocidadeDoTurno({ ...r, ativo: 4000 }, undefined), undefined);
  assert.equal(velocidadeDoTurno(undefined, 100), undefined);
  const g = { ...vazio(), velocidade: 40 };
  assert.equal(comVelocidade(g, undefined).velocidade, 40);
  assert.equal(comVelocidade(g, 20).velocidade, 20);
});

test("textos", () => {
  assert.equal(fmtVelocidade(28.6), "29 t/s");
  assert.equal(fmtVelocidade(4.25), "4,3 t/s");
  const g = { ...vazio(), entrada: 5000, turnos: 1, custo: 0.42, velocidade: 48 };
  assert.equal(resumoGasto(g), "5 mil tokens · US$ 0,42 · 48 t/s");
  assert.equal(resumoGasto(g, 31), "5 mil tokens · US$ 0,42 · ~31 t/s");
  assert.equal(resumoGasto(undefined, 31), "~31 t/s");
  assert.equal(resumoGasto(undefined), "");
});
