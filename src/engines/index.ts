import type { EngineId, Option, Session } from "../types";
import { cachedModels } from "../settings";
import { IS_WINDOWS, type Adapter } from "./base";
import { claude } from "./claude";
import { agy } from "./agy";
import { makeAcp } from "./acp";
import { comandosDoOpencode } from "../agents";

export const opencode = makeAcp({
  id: "opencode", label: "OpenCode", badge: "O", color: "#f5b84a",
  blurb: "Agente aberto com vários provedores, incluindo modelos grátis do OpenCode Zen.",
  program: "opencode", args: ["acp"],
  installHint: IS_WINDOWS ? "npm i -g opencode-ai" : "curl -fsSL https://opencode.ai/install | bash",
  listarComandos: (s) => comandosDoOpencode(s.cwd),
});

export const codex = makeAcp({
  id: "codex", label: "Codex", badge: "X", color: "#34d399",
  blurb: "Codex da OpenAI (login com conta ChatGPT), via adaptador ACP.",
  program: "codex-acp", args: [],
  installHint: "npm i -g @openai/codex @agentclientprotocol/codex-acp && codex login",
});

export const ENGINES: Record<EngineId, Adapter> = { claude, codex, agy, opencode };
/** Adaptador do motor, com Claude como padrão para sessões antigas sem motor gravado. */
export function adapterOf(engine: EngineId | undefined): Adapter {
  return (engine && ENGINES[engine]) || ENGINES.claude;
}

export const ENGINE_ORDER: EngineId[] = ["claude", "codex", "agy", "opencode"];

export function modelOptions(s: Pick<Session, "engine" | "dynModels">): Option[] {
  const a = adapterOf(s.engine);
  if (s.dynModels?.length) return s.dynModels;
  const cached = cachedModels(s.engine);
  if (Array.isArray(cached) && cached.length) return [a.models[0], ...cached.filter((m: Option) => m.id !== "default")];
  return a.models;
}

export function modeOptions(s: Pick<Session, "engine" | "dynModes">): Option[] {
  return s.dynModes?.length ? s.dynModes : adapterOf(s.engine).modes;
}

export type { Adapter };
