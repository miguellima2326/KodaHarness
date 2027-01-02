import { acessoDe } from "../navegador";
import { pedidoDoNavegador, servidorAcp } from "../navegador-logic";
import { Sparkles, Hammer, Map as MapIcon } from "lucide-react";
import { comVelocidade, promptAcp, usoAcp } from "../gasto-logic";
import type { EngineId, Option, Session } from "../types";
import { cacheCommands, cacheModels, cachedModels } from "../settings";
import { separar } from "../remote-logic";
import { endTurn, flush, makePatch, textOf, type Adapter, type Ctx, type Effects } from "./base";
import { parou, ritmoAcp, velocidadeDoTurno } from "../ritmo-logic";
import { fecharPedidos } from "../fila-logic";
import { motivoDoErro } from "../erro-acp-logic";

/**
 * Agent Client Protocol (JSON-RPC 2.0 por stdio). Serve para qualquer agente
 * que fale ACP: `opencode acp`, `codex-acp`, etc.
 */
interface Runtime {
  nextId: number;
  pending: Map<number, "init" | "new" | "load" | "prompt" | "config">;
  ready: boolean;
  canLoad: boolean;
  queue: string[]; /** Ferramentas do navegador do Koda (specs/031). */ mcp: object[];
}
const rt = new Map<string, Runtime>();

function call(s: Session, ctx: Ctx, method: string, params: unknown, kind?: Runtime["pending"] extends Map<number, infer K> ? K : never) {
  const r = rt.get(s.localId)!;
  const id = r.nextId++;
  if (kind) r.pending.set(id, kind);
  ctx.write({ jsonrpc: "2.0", id, method, params });
}

function configToOptions(opts: any[] | undefined, category: string): { list?: Option[]; current?: string } {
  const o = opts?.find((x) => x.category === category || x.id === category);
  if (!o) return {};
  return {
    current: o.currentValue,
    list: (o.options ?? []).map((v: any) => ({ id: v.value, label: String(v.name ?? v.value).replace(/^opencode\//, ""), hint: v.description })),
  };
}

function prompt(s: Session, text: string, ctx: Ctx) {
  call(s, ctx, "session/prompt", { sessionId: s.remoteId, prompt: [{ type: "text", text }] }, "prompt");
}

function applyChoice(s: Session, ctx: Ctx, configId: string, value: string) {
  if (!value || value === "default") return;
  call(s, ctx, "session/set_config_option", { sessionId: s.remoteId, configId, value }, "config");
}

function handleUpdate(s: Session, u: any): Session {
  switch (u.sessionUpdate) {
    case "usage_update":
      return { ...s, gasto: usoAcp(s.gasto, u) };
    case "available_commands_update": {
      const commands = (u.availableCommands ?? []).map((c: any) => ({ name: c.name, description: c.description, hint: c.input?.hint }));
      cacheCommands(s.engine, commands);
      return { ...s, commands };
    }
    case "agent_message_chunk": {
      const base = s.thinkBuf ? { ...s, items: [...s.items, { kind: "thinking" as const, text: s.thinkBuf }], thinkBuf: "" } : s;
      return { ...base, streaming: base.streaming + textOf(u.content) };
    }
    case "agent_thought_chunk": {
      const base = s.streaming ? flush(s) : s;
      return { ...base, thinkBuf: base.thinkBuf + textOf(u.content) };
    }
    case "user_message_chunk": {
      const base = flush(s);
      const last = base.items[base.items.length - 1];
      const t = textOf(u.content);
      if (last?.kind === "user" && u.messageId && last.mid === u.messageId)
        return { ...base, items: [...base.items.slice(0, -1), { ...last, text: last.text + t }] };
      return { ...base, items: [...base.items, { kind: "user", text: t, mid: u.messageId }] };
    }
    case "tool_call": {
      const base = flush(s);
      if (base.items.some((i) => i.kind === "tool" && i.id === u.toolCallId)) return handleUpdate(base, { ...u, sessionUpdate: "tool_call_update" });
      return { ...base, items: [...base.items, { kind: "tool", id: u.toolCallId, name: u.title || u.name || u.kind || "ferramenta", input: u.rawInput ?? {} }] };
    }
    case "tool_call_update": {
      const done = u.status === "completed" || u.status === "failed";
      return {
        ...s,
        items: s.items.map((i) => {
          if (i.kind !== "tool" || i.id !== u.toolCallId) return i;
          const input = u.rawInput && Object.keys(u.rawInput).length ? u.rawInput : i.input;
          const out = textOf(u.content) || (u.rawOutput?.output ?? "");
          const d = Array.isArray(u.content) ? u.content.find((c: any) => c.type === "diff") : null;
          if (d) return { ...i, input, patch: makePatch(d.path, d.oldText ?? null, d.newText ?? ""), ...(done ? { result: out, isError: u.status === "failed" } : {}) };
          return { ...i, input, name: i.name === "ferramenta" && u.title ? u.title : i.name, ...(done ? { result: out, isError: u.status === "failed" } : {}) };
        }),
      };
    }
  }
  return s;
}

export function makeAcp(o: {
  id: EngineId; label: string; badge: string; color: string; blurb: string;
  program: string; args: string[]; installHint: string;
  listarComandos?: Adapter["listarComandos"];
}): Adapter {
  return {
    id: o.id, label: o.label, badge: o.badge, color: o.color, blurb: o.blurb,
    defaultProgram: o.program, installHint: o.installHint,
    persist: true,
    restartOnOptionChange: false,
    listarComandos: o.listarComandos,
    models: [{ id: "default", label: "Padrão", hint: "O modelo configurado no agente", icon: Sparkles }],
    modes: [
      { id: "default", label: "Padrão", hint: "Modo padrão do agente", icon: Hammer },
      { id: "plan", label: "Planejar", hint: "Só lê e planeja (se o agente suportar)", icon: MapIcon },
    ],

    command(_s, cfg) {
      return { program: cfg.program || o.program, args: o.args };
    },

    onStarted(s, ctx) {
      rt.set(s.localId, { nextId: 1, pending: new Map(), ready: false, canLoad: false, queue: [], mcp: [] });
      call(s, ctx, "initialize", {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
        clientInfo: { name: "koda", version: "0.1.0" },
      }, "init");
    },

    send(s, text, ctx) {
      const r = rt.get(s.localId);
      if (r?.ready && s.remoteId) prompt(s, text, ctx);
      else r?.queue.push(text);
    },

    answer(_s, item, choice, ctx) {
      const opts: any[] = item.raw ?? [];
      const want = choice === "deny" ? ["reject_once", "reject_always"] : choice === "always" ? ["allow_always", "allow_once"] : ["allow_once", "allow_always"];
      const opt = want.map((k) => opts.find((x) => x.kind === k)).find(Boolean) ?? opts[0];
      ctx.write({
        jsonrpc: "2.0", id: JSON.parse(item.requestId),
        result: { outcome: opt ? { outcome: "selected", optionId: opt.optionId } : { outcome: "cancelled" } },
      });
    },

    interrupt(s, ctx) {
      if (!s.remoteId) return "kill";
      // O protocolo pede resposta "cancelado" a cada permissão em aberto.
      for (const i of s.items) if (i.kind === "permission" && !i.resolved && !pedidoDoNavegador(i.requestId))
        ctx.write({ jsonrpc: "2.0", id: JSON.parse(i.requestId), result: { outcome: { outcome: "cancelled" } } });
      ctx.patch((x) => ({ ...x, items: fecharPedidos(x.items) }));
      ctx.write({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId: s.remoteId } });
    },

    setOption(s, key, value, ctx) {
      if (rt.get(s.localId)?.ready && s.remoteId) applyChoice(s, ctx, key === "model" ? "model" : "mode", value);
    },

    onExit(s) { rt.delete(s.localId); },

    onLine(s, msg, fx: Effects, ctx) {
      const r = rt.get(s.localId);
      if (!r) return s;

      // Resposta a uma chamada nossa.
      if (msg.id != null && !msg.method) {
        const kind = r.pending.get(msg.id);
        r.pending.delete(msg.id);
        if (msg.error) {
          const err = motivoDoErro(msg.error);
          if (kind === "load") { call(s, ctx, "session/new", { cwd: separar(s.cwd).path, mcpServers: r.mcp }, "new"); return s; }
          if (kind === "config") return s;
          return endTurn(s, fx, `${o.label}: ${err}`);
        }
        const res = msg.result ?? {};
        switch (kind) {
          case "init": {
            r.canLoad = !!res.agentCapabilities?.loadSession;
            const nav = acessoDe(s.localId);
            if (nav && res.agentCapabilities?.mcpCapabilities?.http) r.mcp = [servidorAcp(nav.url, nav.segredo)];
            if (s.remoteId && r.canLoad) {
              call(s, ctx, "session/load", { sessionId: s.remoteId, cwd: separar(s.cwd).path, mcpServers: r.mcp }, "load");
              // O agente reenvia o histórico; reconstruímos a partir dele.
              return { ...s, items: [], streaming: "", thinkBuf: "" };
            }
            call(s, ctx, "session/new", { cwd: separar(s.cwd).path, mcpServers: r.mcp }, "new");
            return s;
          }
          case "new":
          case "load": {
            const models = configToOptions(res.configOptions, "model");
            const modes = configToOptions(res.configOptions, "mode");
            if (models.list?.length) cacheModels(o.id, models.list.map(({ id, label }) => ({ id, label })));
            const next: Session = {
              ...flush(s),
              remoteId: res.sessionId ?? s.remoteId,
              dynModels: models.list ? [{ id: "default", label: `Padrão (${(models.current ?? "").replace(/^opencode\//, "")})`, icon: Sparkles }, ...models.list] : s.dynModels,
              dynModes: modes.list?.length ? modes.list : s.dynModes,
            };
            r.ready = true;
            applyChoice(next, ctx, "model", next.model);
            applyChoice(next, ctx, "mode", next.permissionMode);
            const q = r.queue.splice(0);
            for (const t of q) prompt(next, t, ctx);
            return q.length ? next : { ...next, status: "idle" };
          }
          case "prompt":
            s = { ...s, gasto: comVelocidade(promptAcp(s.gasto, res.usage), velocidadeDoTurno(s.ritmo, res.usage?.outputTokens)) };
            if (res.stopReason === "cancelled") { const f = flush(s); s = { ...f, items: [...f.items, { kind: "notice", tone: "info", text: "Interrompido." }] }; }
            return endTurn(s, fx, res.stopReason === "refusal" ? "O agente recusou o pedido." : undefined);
        }
        return s;
      }

      // Pedidos do agente para nós.
      if (msg.method === "session/request_permission" && msg.id != null) {
        const tc = msg.params?.toolCall ?? {};
        fx.notify = { kind: "permission", tool: tc.title ?? tc.kind, input: tc.rawInput, requestId: JSON.stringify(msg.id) };
        return {
          ...flush(s), status: "waiting", ritmo: parou(s.ritmo, Date.now()),
          items: [...flush(s).items, {
            kind: "permission", requestId: JSON.stringify(msg.id), toolName: tc.title ?? tc.kind ?? "ferramenta",
            input: tc.rawInput ?? {}, raw: msg.params?.options,
            canAlways: !!msg.params?.options?.some((x: any) => x.kind === "allow_always"),
          }],
        };
      }
      if (msg.method && msg.id != null) {
        ctx.write({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "Método não suportado pelo Koda" } });
        return s;
      }
      if (msg.method === "session/update") {
        const u = msg.params?.update ?? {};
        // Ao retomar, o agente reenvia o histórico: aquilo não é velocidade.
        return handleUpdate(r.ready ? { ...s, ritmo: ritmoAcp(s.ritmo, u, Date.now()) } : s, u);
      }
      return s;
    },
  };
}

export function acpModels(engine: EngineId): Option[] | null {
  const list = cachedModels(engine);
  return Array.isArray(list) && list.length ? list : null;
}
