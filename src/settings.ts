import { useSyncExternalStore } from "react";
import type { EngineId } from "./types";
import type { PrefsAviso } from "./notify-logic";
import type { Preparacao } from "./worktree-logic";
import type { Maquina } from "./remote";
import type { Canal } from "./atualizacao-logic";
import { APARENCIA_PADRAO, lerAparencia, type Aparencia } from "./tema-logic";
import { aplicar, avisarJanelas } from "./tema";

export interface EngineSettings {
  enabled: boolean;
  program: string;
  env: string; // linhas CHAVE=valor
  defaultModel: string;
  defaultMode: string;
}

export interface Settings {
  defaultEngine: EngineId;
  defaultDir: string;
  notifications: boolean;
  /** Tipos de aviso, som e tempo mínimo (specs/004). `notifications` continua como chave geral. */
  notify?: Partial<PrefsAviso>;
  /** Barra lateral (specs/005): período em dias (0 = tudo), projetos fixados e escondidos (pela pasta). */
  sidebar?: { dias?: number; fixados?: string[]; escondidos?: string[]; projetos?: string[] };
  /** Preparação do worktree por repositório (specs/006), quando não há `.koda/worktree.json`. */
  preparacoes?: Record<string, Preparacao>;
  showThinking: boolean;
  /** Selecionar texto na conversa já copia (specs/013). Ausente = ligado. */
  copiarAoSelecionar?: boolean;
  /** Avisos ao voltar a uma conversa (specs/026). Ausentes = ligados. */
  recap?: boolean;
  avisoTarefaNova?: boolean;
  /** Atualização do Koda (specs/021). Ausente = canal Estável, procurando sozinho. */
  atualizacao?: { canal?: Canal; automatica?: boolean };
  /** Cores escolhidas (specs/023). */
  aparencia: Aparencia;
  /** A cor de antes da 023; fica guardada para quem voltar de versão. */
  accent?: string;
  engines: Record<EngineId, EngineSettings>;
  machines: Maquina[];
}

const DEFAULTS: Settings = {
  defaultEngine: "claude",
  defaultDir: "",
  notifications: true,
  showThinking: true,
  aparencia: APARENCIA_PADRAO,
  machines: [],
  engines: {
    claude: { enabled: true, program: "claude", env: "", defaultModel: "default", defaultMode: "auto" },
    codex: { enabled: false, program: "codex-acp", env: "", defaultModel: "default", defaultMode: "default" },
    agy: { enabled: true, program: "agy", env: "", defaultModel: "default", defaultMode: "default" },
    opencode: { enabled: true, program: "opencode", env: "", defaultModel: "default", defaultMode: "default" },
  },
};

const KEY = "cockpit.settings";

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const engines = { ...DEFAULTS.engines };
    for (const k of Object.keys(engines) as EngineId[])
      engines[k] = { ...DEFAULTS.engines[k], ...(raw.engines?.[k] ?? {}) };
    return { ...DEFAULTS, ...raw, engines, aparencia: lerAparencia(raw.aparencia, raw.accent) };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
aplicar(current.aparencia);
const subs = new Set<() => void>();

export const getSettings = () => current;

export function updateSettings(fn: (s: Settings) => Settings) {
  const antes = current.aparencia;
  current = fn(current);
  localStorage.setItem(KEY, JSON.stringify(current));
  if (current.aparencia !== antes) { aplicar(current.aparencia); avisarJanelas(current.aparencia); }
  subs.forEach((f) => f());
}

export function updateEngine(id: EngineId, patch: Partial<EngineSettings>) {
  updateSettings((s) => ({ ...s, engines: { ...s.engines, [id]: { ...s.engines[id], ...patch } } }));
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => current,
  );
}

export function parseEnv(text: string, home: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "").replace(/^~(?=\/|$)/, home);
  }
  return env;
}

/* ---------- cache de comandos "/" por motor ---------- */
export function cachedCommands(engine: EngineId) {
  try { return JSON.parse(localStorage.getItem(`cockpit.cmds.${engine}`) ?? "null"); } catch { return null; }
}
export function cacheCommands(engine: EngineId, list: unknown) {
  localStorage.setItem(`cockpit.cmds.${engine}`, JSON.stringify(list));
}

/* ---------- cache de modelos descobertos ---------- */
export function cachedModels(engine: EngineId) {
  try { return JSON.parse(localStorage.getItem(`cockpit.models.${engine}`) ?? "null"); } catch { return null; }
}
export function cacheModels(engine: EngineId, list: unknown) {
  localStorage.setItem(`cockpit.models.${engine}`, JSON.stringify(list));
}
