// Modelos que o agente informa por comando próprio.
import { invoke } from "@tauri-apps/api/core";
import { modelosAgy } from "./agents-logic";
import { cacheModels, getSettings, parseEnv } from "./settings";

/** Pede a lista ao `agy` (vale a conta logada) e guarda para o seletor. */
export async function carregarModelosAgy(home: string): Promise<boolean> {
  const cfg = getSettings().engines.agy;
  if (!cfg.enabled) return false;
  const r = await invoke<{ stdout: string }>("run_capture", {
    program: cfg.program || "agy", args: ["models"], cwd: null, env: parseEnv(cfg.env, home), remote: null,
  });
  const lista = modelosAgy(r.stdout);
  if (lista.length) cacheModels("agy", lista);
  return lista.length > 0;
}
