import { Sparkles, FilePen, Map as MapIcon, ShieldOff, Wand2 } from "lucide-react";
import { endTurn, flush, IS_WINDOWS, type Adapter } from "./base";
import { skillsAgy } from "../agents";
import { avisoNegadoAgy } from "../agents-logic";
import { comVelocidade, somarAgy } from "../gasto-logic";
import { escreveu, parou, velocidadeDoTurno } from "../ritmo-logic";
import { cacheCommands } from "../settings";

/** Antigravity CLI (`agy`): stream-json próprio, com eventos `step_update`. */
export const agy: Adapter = {
  id: "agy",
  label: "Antigravity",
  badge: "A",
  color: "#7aa2ff",
  blurb: "CLI do Google Antigravity (modelos Gemini).",
  defaultProgram: "agy",
  installHint: IS_WINDOWS ? "irm https://antigravity.google/cli/install.ps1 | iex" : "curl -fsSL https://antigravity.google/cli/install.sh | bash",
  persist: true,
  restartOnOptionChange: true,
  models: [{ id: "default", label: "Padrão", hint: "O modelo configurado no agy", icon: Sparkles }],
  modes: [
    { id: "default", label: "Padrão", hint: "O modo configurado no agy", icon: Wand2 },
    { id: "auto", label: "Auto", hint: "Aprova edições e comandos seguros (nem toda conta tem)", icon: Wand2 },
    { id: "accept-edits", label: "Aceitar edições", hint: "Edita arquivos sem perguntar", icon: FilePen },
    { id: "plan", label: "Planejar", hint: "Só lê e planeja", icon: MapIcon },
    { id: "bypass", label: "Sem travas", hint: "Aprova tudo sem perguntar — cuidado", icon: ShieldOff, tone: "danger" },
  ],

  command(s, cfg) {
    const args = ["--input-format", "stream-json", "--output-format", "stream-json", "-p="];
    if (s.model && s.model !== "default") args.push("--model", s.model);
    if (s.permissionMode === "bypass") args.push("--dangerously-skip-permissions");
    else if (s.permissionMode && s.permissionMode !== "default") args.push("--mode", s.permissionMode);
    if (s.remoteId) args.push("--conversation", s.remoteId);
    return { program: cfg.program || "agy", args };
  },

  // O agy não manda a lista de comandos "/": vem das skills instaladas (specs/003, research §4).
  onStarted(s, ctx) {
    skillsAgy(s.cwd)
      .then((cmds) => {
        if (!cmds.length) return;
        cacheCommands("agy", cmds);
        ctx.patch((x) => ({ ...x, commands: cmds }));
      })
      .catch(() => {});
  },

  send(_s, text, ctx) {
    ctx.write({ event: "user", message: { role: "user", content: text } });
  },

  answer() {}, // em modo print o agy não pede permissão: o modo decide

  interrupt() {
    return "kill"; // retomado depois com --conversation
  },

  onLine(s, msg, fx) {
    switch (msg.event) {
      case "init":
        return { ...s, remoteId: msg.conversation_id ?? s.remoteId };
      case "step_update": {
        const u = msg.step_update ?? {};
        const id = `agy-${u.step_index}`;
        if (u.step_type === "agent_response") {
          const ritmo = u.text_delta ? escreveu(s.ritmo, u.text_delta.length, Date.now()) : s.ritmo;
          const next = { ...s, ritmo: u.state === "DONE" ? parou(ritmo, ritmo?.ultimo ?? 0) : ritmo, streaming: s.streaming + (u.text_delta ?? "") };
          return u.state === "DONE" ? flush(next) : next;
        }
        if (u.step_type === "tool") {
          const failed = /ERROR|FAIL|CANCEL/.test(u.state ?? "");
          const exists = s.items.some((i) => i.kind === "tool" && i.id === id);
          const base = flush(s);
          if (!exists)
            return { ...base, items: [...base.items, { kind: "tool", id, name: u.tool_name ?? "ferramenta", input: u.tool_info?.parameters ?? {}, ...(u.state === "DONE" || failed ? { result: u.tool_info?.output ?? u.error ?? "", isError: failed } : {}) }] };
          if (u.state === "DONE" || failed)
            return { ...base, items: base.items.map((i) => (i.kind === "tool" && i.id === id ? { ...i, result: u.tool_info?.output ?? u.output ?? u.error ?? "", isError: failed } : i)) };
          return base;
        }
        return s;
      }
      case "result": {
        const r = msg.result ?? {};
        const ok = r.status === "SUCCESS";
        let next = s;
        // Se nada veio em streaming, usa a resposta final.
        if (!s.streaming && r.response && !s.items.some((i, k) => k === s.items.length - 1 && i.kind === "text"))
          next = { ...s, streaming: r.response };
        if (r.usage) {
          const g = somarAgy(next.gasto, r.usage);
          // O raciocínio não chega em pedaços: fica fora dos tokens e do tempo.
          const escritos = g.saida - (next.gasto?.saida ?? 0) - (g.raciocinio - (next.gasto?.raciocinio ?? 0));
          next = { ...next, gasto: comVelocidade(g, velocidadeDoTurno(s.ritmo, escritos)) };
        }
        return { ...endTurn(next, fx, ok ? avisoNegadoAgy(r.denied_actions) : r.error || `agy: ${r.status}`), remoteId: r.conversation_id ?? s.remoteId };
      }
    }
    return s;
  },
};
