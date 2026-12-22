import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import {
  lerTarefas, lerSpec, comStatus, aprovada, montarFeatures, proximoPasso, instrucoesDaSkill, mensagemDoPasso,
} from "../src/sdd-logic.ts";

test("tarefas e spec", () => {
  const t = lerTarefas("# T\n- [x] T001 Regras\n- [ ] T002 [P] Tela\n  - [X] sub sem id\n* [ ] T010b outra\ntexto - [ ] não\n");
  assert.deepEqual(t.map((x) => [x.id, x.feita]), [["T001", true], ["T002", false], ["#3", true], ["T010b", false]]);
  assert.equal(t[1].texto, "Tela");
  const s = lerSpec("# Especificação: SDD dentro do Koda\n\n**Status**: Rascunho (aguardando aprovação)\n");
  assert.deepEqual(s, { titulo: "SDD dentro do Koda", status: "Rascunho (aguardando aprovação)" });
  assert.equal(aprovada(s.status), false);
  assert.equal(aprovada(lerSpec(comStatus("# X\n\n**Status**: Rascunho\n", "Aprovada")).status), true);
  assert.equal(comStatus("# X\ncorpo\n", "Aprovada"), "# X\n\n**Status**: Aprovada\ncorpo\n");
});

test("features e próximo passo", () => {
  const arq = ["specs/001-a/spec.md", "specs/001-a/plan.md", "specs/001-a/tasks.md", "specs/002-b/spec.md", "specs/002-b/plan.md",
    "specs/010-c/spec.md", "specs/003-d/tasks.md", "specs/x/checklists/r.md", "specs/README.md"];
  const c: Record<string, string> = { "specs/001-a/tasks.md": "- [x] T1 a\n- [x] T2 b", "specs/003-d/tasks.md": "- [x] T1\n- [ ] T2", "specs/010-c/spec.md": "# Especificação: Coisa C\n" };
  const f = montarFeatures(arq, (p) => c[p]);
  assert.deepEqual(f.map((x) => [x.pasta, x.etapa]), [["010-c", "spec"], ["003-d", "tarefas"], ["002-b", "plano"], ["001-a", "pronta"]]);
  assert.equal(f[0].titulo, "Coisa C");
  assert.deepEqual(f.map(proximoPasso), ["plan", "implement", "tasks", null]);
});

test("specs reais do Koda", () => {
  const raiz = new URL("../", import.meta.url).pathname;
  const arq = readdirSync(raiz + "specs").flatMap((p) => existsSync(raiz + "specs/" + p + "/spec.md") ? readdirSync(raiz + "specs/" + p).map((x) => `specs/${p}/${x}`) : []);
  const f = montarFeatures(arq, (p) => readFileSync(raiz + p, "utf8"));
  const f008 = f.find((x) => x.pasta === "008-custo-por-sessao")!;
  assert.equal(f008.etapa, "tarefas");
  assert.equal(f008.tarefas.filter((t) => t.feita).length, 8);
  assert.equal(f008.tarefas.length, 9);
  assert.equal(f.find((x) => x.pasta === "007-comparar-agentes")?.tem.plan, true);
});

test("mensagem do passo para cada agente", () => {
  const skill = "---\nname: x\ndescription: \"y\"\n---\n\n## User Input\n\n```text\n$ARGUMENTS\n```\n\nFaça a spec.";
  assert.equal(instrucoesDaSkill(skill, "exportar CSV"), "## User Input\n\n```text\nexportar CSV\n```\n\nFaça a spec.");
  assert.match(instrucoesDaSkill("sem argumentos", ""), /Entrada: \(nenhuma\)/);
  const c = mensagemDoPasso("specify", "claude", "exportar CSV", skill);
  assert.equal(c.texto, "/speckit-specify exportar CSV");
  assert.equal(c.resumo, "Especificar (Spec Kit): exportar CSV");
  const x = mensagemDoPasso("plan", "codex", "", skill);
  assert.match(x.texto, /^Siga o passo "plan" do método Spec Kit/);
  assert.match(x.texto, /\(nenhum\)/);
  assert.equal(mensagemDoPasso("plan", "codex", "", null).texto, "/speckit-plan", "sem skill: tenta o comando");
});

test("feature atual e branch", async () => {
  const { featureAtualJson, outraBranch } = await import("../src/sdd-logic.ts");
  assert.deepEqual(JSON.parse(featureAtualJson("011-sdd")), { feature_directory: "specs/011-sdd" });
  assert.equal(outraBranch("011-sdd", "011-sdd"), false);
  assert.equal(outraBranch("main", "011-sdd"), true);
  assert.equal(outraBranch("HEAD", "011-sdd"), false);
});
