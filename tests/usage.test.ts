import { test } from "node:test";
import assert from "node:assert/strict";
import { usoClaude, usoCodex, nomeJanela, quandoRenova, haQuanto, renovou, semUso } from "../src/usage-logic.ts";

test("Claude: 5 horas, semana e créditos (evento real)", () => {
  const u = usoClaude({
    status: "allowed", resetsAt: 1797924000, rateLimitType: "five_hour", overageStatus: "rejected", overageDisabledReason: "out_of_credits", isUsingOverage: false,
    unifiedWindows: { five_hour: { utilization: 0.55, resetsAt: 1797924000, status: "allowed" }, seven_day: { utilization: 0.22, resetsAt: 1798380000, status: "allowed" } },
  }, 5);
  assert.deepEqual(u, { janelas: [{ nome: "5 horas", pct: 55, renovaEm: 1797924000 }, { nome: "Semana", pct: 22, renovaEm: 1798380000 }], extras: "Sem créditos extras", em: 5 });
  assert.equal(usoClaude({ unifiedWindows: { five_hour: { utilization: 1 } }, isUsingOverage: true })!.extras, "Usando créditos extras agora");
  assert.equal(usoClaude(null), null);
});

test("Codex: janela de 30 dias do plano grátis (log real)", () => {
  const u = usoCodex({ limit_id: "codex", primary: { used_percent: 44.0, window_minutes: 43200, resets_at: 1797445660 }, secondary: null, credits: { has_credits: false, unlimited: false, balance: null }, plan_type: "free" }, 9);
  assert.deepEqual(u, { janelas: [{ nome: "30 dias", pct: 44, renovaEm: 1797445660 }], extras: "Sem créditos extras", plano: "plano grátis", em: 9 });
  const p = usoCodex({ primary: { used_percent: 10, window_minutes: 300, resets_in_seconds: 60 }, secondary: { used_percent: 3, window_minutes: 10080 }, credits: { has_credits: true, balance: "12.5" }, plan_type: "plus" }, 1_000_000);
  assert.deepEqual(p!.janelas.map((j) => [j.nome, j.pct, j.renovaEm]), [["5 horas", 10, 1060], ["Semana", 3, undefined]]);
  assert.equal(p!.extras, "Créditos: 12.5");
  assert.equal(nomeJanela(1440), "1 dia");
  assert.equal(nomeJanela(4320), "3 dias");
});

test("quando renova e há quanto", () => {
  const agora = new Date(2026, 11, 22, 10, 0).getTime();
  const ts = (d: Date) => d.getTime() / 1000;
  assert.equal(quandoRenova(ts(new Date(2026, 11, 22, 14, 0)), agora), "às 14:00");
  assert.equal(quandoRenova(ts(new Date(2026, 11, 23, 9, 5)), agora), "amanhã 09:05");
  assert.equal(quandoRenova(ts(new Date(2026, 11, 25, 18, 0)), agora), "sex 18:00");
  assert.equal(quandoRenova(ts(new Date(2027, 0, 10, 18, 0)), agora), "10/01");
  assert.equal(haQuanto(agora - 30_000, agora), "agora");
  assert.equal(haQuanto(agora - 5 * 60_000, agora), "há 5 min");
  assert.ok(renovou({ nome: "x", pct: 50, renovaEm: agora / 1000 - 1 }, agora));
  assert.match(semUso("opencode"), /grátis/);
});
