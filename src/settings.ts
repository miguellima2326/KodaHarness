import { useSyncExternalStore } from "react";
import type { EngineId } from "./types";
import type { PrefsAviso } from "./notify-logic";
import type { Preparacao } from "./worktree-logic";
import type { Maquina } from "./remote";
import type { Canal } from "./atualizacao-logic";

export interface EngineSettings {
  enabled: boolean;
  program: string;
  env: string; // linhas CHAVE=valor
  defaultModel: string;
  defaultMode: string;
}

export type Accent = "limao" | "menta" | "ambar" | "lilas";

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
  /** Atualização do Koda (specs/021). Ausente = canal Estável, procurando sozinho. */
  atualizacao?: { canal?: Canal; automatica?: boolean };
  accent: Accent;
  engines: Record<EngineId, EngineSettings>;
  machines: Maquina[];
}

const DEFAULTS: Settings = {
  defaultEngine: "claude",
  defaultDir: "",
  notifications: true,
  showThinking: true,
  accent: "limao",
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
    return { ...DEFAULTS, ...raw, engines };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const subs = new Set<() => void>();

export const getSettings = () => current;

export function updateSettings(fn: (s: Settings) => Settings) {
  current = fn(current);
  localStorage.setItem(KEY, JSON.stringify(current));
  applyAccent(current.accent);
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

/* ---------- cor de destaque (sólida e fosca) ---------- */
export const ACCENTS: Record<Accent, { label: string; a: string; a2: string; solid: string }> = {
  limao: { label: "Limão (Koda)", a: "#b6f23c", a2: "#cdf77a", solid: "#b6f23c" },
  menta: { label: "Menta", a: "#7fe0b8", a2: "#a8ecd0", solid: "#7fe0b8" },
  ambar: { label: "Âmbar", a: "#f2c25c", a2: "#f6d48a", solid: "#f2c25c" },
  lilas: { label: "Lilás", a: "#c3a6f0", a2: "#d7c4f5", solid: "#c3a6f0" },
};

export function applyAccent(id: Accent) {
  const c = ACCENTS[id] ?? ACCENTS.limao;
  const r = document.documentElement.style;
  r.setProperty("--accent", c.a);
  r.setProperty("--accent-2", c.a2);
  r.setProperty("--grad", c.solid);
  r.setProperty("--grad-soft", `${c.a}12`);
}
applyAccent(current.accent);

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
