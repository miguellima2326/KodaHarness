import { Sparkles, Gem, Scale, Zap, Hand, FilePen, Map as MapIcon, ShieldOff, Wand2 } from "lucide-react";
import type { Item } from "../types";
import { separar } from "../remote-logic";
import { comSugestao } from "../sugestao-logic";
import { comRecap, duracaoDoCache, ehResultadoDoRecap, gastoDoRecap } from "../retorno-logic";
import { cacheCommands, cacheModels } from "../settings";
import { modelosClaude } from "../agents-logic";
import { usoClaude } from "../usage-logic";
import { acessoDe } from "../navegador";
import { argsClaude } from "../navegador-logic";
import { compactou, comVelocidade, novoProcesso, somarClaude } from "../gasto-logic";
import { ritmoClaude, velocidadeClaude } from "../ritmo-logic";
import type { FilePatch, SlashCommand } from "../types";
import { entrou, fecharPedidos, temEntregue, tirar } from "../fila-logic";
import { endTurn, flush, textOf, IS_WINDOWS, type Adapter } from "./base";

function toPatch(r: any): FilePatch | undefined {
  if (!r || typeof r !== "object" || !r.filePath) return undefined;
  if (Array.isArray(r.structuredPatch) && r.structuredPatch.length)
    return { path: r.filePath, kind: r.type === "create" ? "create" : "update", hunks: r.structuredPatch };
  return undefined;
}

function attachResult(items: Item[], block: any, extra?: any): Item[] {
  const patch = toPatch(extra);
  return items.map((it) =>
    it.kind === "tool" && it.id === block.tool_use_id
      ? { ...it, result: textOf(block.content), isError: !!block.is_error, ...(patch ? { patch } : {}) }
      : it,
  );
}

function assistantBlocks(content: any[]): Item[] {
  const out: Item[] = [];
  for (const b of content ?? []) {
    if (b.type === "text" && b.text?.trim()) out.push({ kind: "text", text: b.text });
    else if (b.type === "thinking" && b.thinking?.trim()) out.push({ kind: "thinking", text: b.thinking });
    else if (b.type === "tool_use") out.push({ kind: "tool", id: b.id, name: b.name, input: b.input });
  }
  return out;
}

function isNoise(text: string) {
  const t = text.trimStart();
  return t.startsWith("<local-command") || t.startsWith("<command-") || t.startsWith("<system-reminder>") || t.startsWith("Caveat:");
}

/** Converte linhas do .jsonl do histórico do Claude em itens. */
export function claudeHistoryToItems(rows: any[]): Item[] {
  let items: Item[] = [];
  for (const r of rows) {
    const content = r.message?.content;
    // Mensagem que entrou no meio do trabalho (specs/028).
    if (r.type === "queued") { const t = textOf(r.prompt); if (t.trim() && !isNoise(t)) items.push({ kind: "user", text: t }); }
    else if (r.type === "assistant") items.push(...assistantBlocks(content));
    else if (r.type === "user") {
      if (r.isMeta) continue;
      if (r.isCompactSummary) { items.push({ kind: "compact", text: textOf(content) }); continue; }
      if (typeof content === "string") {
        if (!isNoise(content)) items.push({ kind: "user", text: content });
      } else if (Array.isArray(content)) {
        for (const b of content) {
          if (b.type === "tool_result") items = attachResult(items, b, r.toolUseResult);
          else if (b.type === "text" && /^\[Request interrupted by user/.test(b.text)) items.push({ kind: "notice", tone: "info", text: "Interrompido." });
          else if (b.type === "text" && !isNoise(b.text)) items.push({ kind: "user", text: b.text });
        }
      }
    }
  }
  return items;
}

export const claude: Adapter = {
  id: "claude",
  label: "Claude Code",
  badge: "C",
  color: "#b197fc",
  blurb: "Usa sua assinatura do Claude (Pro/Max) pelo CLI oficial.",
  defaultProgram: "claude",
  installHint: IS_WINDOWS ? "irm https://claude.ai/install.ps1 | iex  (no PowerShell)" : "curl -fsSL https://claude.ai/install.sh | bash",
  persist: false,
  restartOnOptionChange: true,
  modoAoVivo: true,
  models: [
    { id: "default", label: "Padrão", hint: "O modelo configurado no Claude Code", icon: Sparkles },
    { id: "opus", label: "Opus", hint: "O mais capaz; consome mais do limite", icon: Gem },
    { id: "sonnet", label: "Sonnet", hint: "Equilíbrio entre qualidade e velocidade", icon: Scale },
    { id: "haiku", label: "Haiku", hint: "Rápido e econômico, para tarefas simples", icon: Zap },
  ],
  modes: [
    { id: "auto", label: "Auto", hint: "Claude decide o que é seguro e pede o resto", icon: Wand2 },
    { id: "default", label: "Perguntar", hint: "Pede antes de editar ou rodar comandos", icon: Hand },
    { id: "acceptEdits", label: "Aceitar edições", hint: "Edita arquivos sem perguntar", icon: FilePen },
    { id: "plan", label: "Planejar", hint: "Só lê e planeja, não altera nada", icon: MapIcon },
    { id: "bypassPermissions", label: "Sem travas", hint: "Faz tudo sem perguntar — cuidado", icon: ShieldOff, tone: "danger" },
  ],

  command(s, cfg) {
    const args = [
      "-p", "--input-format", "stream-json", "--output-format", "stream-json",
      "--verbose", "--include-partial-messages", "--permission-prompt-tool", "stdio",
    ];
    // Só local: um claude antigo na máquina remota não aceitaria a opção (specs/015).
    if (!separar(s.cwd).machineId) args.push("--prompt-suggestions", "true");
    const nav = acessoDe(s.localId);
    if (nav) args.push(...argsClaude(nav.url));
    if (s.remoteId) args.push("--resume", s.remoteId);
    if (s.model && s.model !== "default") args.push("--model", s.model);
    if (s.effort) args.push("--effort", s.effort);
    const mode = s.permissionMode === "manual" ? "default" : s.permissionMode;
    if (mode) args.push("--permission-mode", mode);
    return { program: cfg.program || "claude", args };
  },

  imagens: true,

  setOption(_s, _key, value, ctx) {
    const mode = value === "manual" ? "default" : value;
    // Se não der para escrever, o processo novo já nasce no modo certo.
    ctx.write({ type: "control_request", request_id: `koda-modo-${crypto.randomUUID()}`, request: { subtype: "set_permission_mode", mode } })
      .catch(() => ctx.patch((x) => ({ ...x, reiniciar: true })));
  },

  send(_s, text, ctx, imagens, id) {
    const content = imagens?.length
      ? [...imagens.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.dados } })), ...(text ? [{ type: "text", text }] : [])]
      : text;
    ctx.write({ type: "user", uuid: id, message: { role: "user", content } });
  },

  cancelarMensagem(_s, id, ctx) {
    ctx.write({ type: "control_request", request_id: `koda-cancela-${id}`, request: { subtype: "cancel_async_message", message_uuid: id } });
  },

  // Comando local do CLI: não vira mensagem nem turno; a resposta chega no `result`.
  pedirRecap(_s, ctx) {
    return ctx.write({ type: "user", message: { role: "user", content: "/recap" } });
  },

  answer(_s, item, choice, ctx) {
    const decision: any = choice === "deny"
      ? { behavior: "deny", message: item.toolName === "AskUserQuestion" ? "O usuário preferiu não responder a estas perguntas." : "O usuário negou esta ação." }
      : { behavior: "allow", updatedInput: item.input };
    if (choice === "always" && item.raw) decision.updatedPermissions = item.raw;
    ctx.write({
      type: "control_response",
      response: { subtype: "success", request_id: item.requestId, response: decision },
    });
  },

  // Pede ao CLI a lista de modelos com as versões (Opus 5.6, Sonnet 5.5…) para o seletor.
  onStarted(_s, ctx) {
    // Processo novo: o custo acumulado que o Claude informa recomeça do zero (specs/008).
    ctx.patch((x) => ({ ...x, gasto: novoProcesso(x.gasto), recapPedido: undefined, filaAoVivo: undefined, entreTurnos: undefined }));
    ctx.write({ type: "control_request", request_id: "koda-init", request: { subtype: "initialize" } });
  },

  interrupt(_s, ctx) {
    ctx.write({ type: "control_request", request_id: crypto.randomUUID(), request: { subtype: "interrupt" } });
  },

  onLine(s, msg, fx) {
    if (msg.type === "stream_event" || msg.type === "system") {
      const ritmo = ritmoClaude(s.ritmo, msg, Date.now());
      if (ritmo !== s.ritmo) s = { ...s, ritmo };
    }
    switch (msg.type) {
      case "system": {
        if (msg.subtype === "init") {
          const known = new Map((s.commands ?? []).map((c) => [c.name, c]));
          const commands: SlashCommand[] = (msg.slash_commands ?? []).map((n: string) => known.get(n) ?? { name: n });
          if (commands.length) cacheCommands("claude", commands);
          const assinatura = msg.apiKeySource === "none";
          return { ...s, remoteId: msg.session_id, commands: commands.length ? commands : s.commands, gasto: s.gasto ? { ...s.gasto, assinatura } : s.gasto, assinatura };
        }
        if (msg.subtype === "compact_boundary") return { ...s, gasto: compactou(s.gasto, msg.compact_metadata) };
        if (msg.subtype === "commands_changed" && Array.isArray(msg.commands)) {
          const commands: SlashCommand[] = msg.commands.map((c: any) => ({ name: c.name, description: c.description, hint: c.argumentHint }));
          cacheCommands("claude", commands);
          return { ...s, commands };
        }
        return s;
      }
      // O que foi feito de cada mensagem nossa (specs/028). Um `claude` antigo não avisa: aí a fila espera o fim.
      case "command_lifecycle": {
        if (!s.filaAoVivo) s = { ...s, filaAoVivo: true };
        const id = msg.command_uuid;
        if (!s.fila?.some((m) => m.entregue && m.id === id)) return s;
        if (msg.state === "started") return entrou(s, id, Date.now());
        if (msg.state !== "cancelled") return s;
        const n = tirar(s, id);
        return n.entreTurnos && !temEntregue(n) ? endTurn({ ...n, entreTurnos: undefined }, fx) : n;
      }
      // /clear: o Claude começa outra conversa, com outro id (specs/013, História 1).
      case "conversation_reset":
        return {
          ...s, remoteId: msg.new_conversation_id ?? s.remoteId, path: undefined, streaming: "", thinkBuf: "",
          gasto: undefined, sugestao: undefined, recap: undefined, recapPedido: undefined, items: [{ kind: "notice", tone: "info", text: "Conversa limpa. O agente não lembra mais do que veio antes." }],
        };
      case "stream_event": {
        const ev = msg.event;
        if (msg.parent_tool_use_id) return s;
        if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta")
          return { ...s, streaming: s.streaming + ev.delta.text };
        return s;
      }
      case "assistant":
        if (msg.parent_tool_use_id) return s;
        // Resumo pedido pelo Koda (specs/026): vem inteiro no `result`, não é fala do agente.
        if (s.recapPedido && msg.message?.model === "<synthetic>") return s;
        return { ...s, streaming: "", items: [...s.items, ...assistantBlocks(msg.message?.content)] };
      case "user": {
        const content = msg.message?.content;
        if (!Array.isArray(content)) return s;
        let items = s.items;
        const extra = msg.tool_use_result ?? msg.toolUseResult;
        for (const b of content) if (b.type === "tool_result") items = attachResult(items, b, extra);
        return { ...s, items };
      }
      case "control_request": {
        const r = msg.request;
        if (r?.subtype !== "can_use_tool") return s;
        fx.notify = { kind: "permission", tool: r.tool_name, input: r.input, requestId: msg.request_id };
        return {
          ...s, status: "waiting",
          items: [...s.items, {
            kind: "permission", requestId: msg.request_id, toolName: r.tool_name, input: r.input,
            canAlways: !!r.permission_suggestions?.length, raw: r.permission_suggestions,
          }],
        };
      }
      case "control_response": {
        const r = msg.response;
        // Modo recusado (ex.: Auto indisponível para o modelo): a pessoa precisa saber.
        if (r?.request_id?.startsWith("koda-modo-") && r.subtype === "error")
          return { ...s, items: [...s.items, { kind: "notice", tone: "error", text: `Não consegui trocar o modo: ${r.error}` }] };
        if (r?.request_id !== "koda-init" || r.subtype !== "success") return s;
        const lista = modelosClaude(r.response?.models);
        if (!lista.length) return s;
        cacheModels("claude", lista.filter((m) => m.id !== "default"));
        const icone = (id: string) => id === "default" ? Sparkles : /opus|fable/.test(id) ? Gem : /haiku/.test(id) ? Zap : Scale;
        return { ...s, dynModels: lista.map((m) => ({ ...m, icon: icone(m.id) })) };
      }
      case "prompt_suggestion":
        return comSugestao(s, msg.suggestion);
      case "rate_limit_event": {
        fx.usage = usoClaude(msg.rate_limit_info) ?? undefined;
        return s;
      }
      case "result": {
        const g = comVelocidade(somarClaude(s.gasto, msg), velocidadeClaude(s.ritmo));
        if (s.assinatura) g.assinatura = true;
        if (ehResultadoDoRecap(s, msg)) return comRecap({ ...s, gasto: gastoDoRecap(s.gasto, g) }, msg);
        s = { ...s, gasto: g, cacheMs: duracaoDoCache(msg.usage, s.cacheMs) };
        const parado = String(msg.terminal_reason ?? "").startsWith("aborted");
        const erro = !parado && (msg.is_error || msg.subtype?.startsWith("error")) ? msg.result || `Erro: ${msg.subtype}` : undefined;
        if (parado) { const f = flush(s); s = { ...f, items: [...fecharPedidos(f.items), { kind: "notice", tone: "info", text: "Interrompido." }] }; }
        // Há mensagem nossa com o agente: ele emenda nela sozinho, então a sessão segue trabalhando.
        if (temEntregue(s)) {
          const f = flush(s);
          return { ...f, status: "running", entreTurnos: true, items: erro ? [...f.items, { kind: "notice", tone: "error", text: erro }] : f.items };
        }
        return endTurn(s, fx, erro);
      }
    }
    return s;
  },
};
