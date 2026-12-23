// Modelos que o agente informa por comando próprio.
import { invoke } from "@tauri-apps/api/core";
import { modelosAgy, modelosOpencode } from "./agents-logic";
import { cacheModels, getSettings, parseEnv } from "./settings";

/** Pergunta a cada agente os modelos, para o seletor já vir preenchido antes da primeira sessão. */
export async function carregarModelos(home: string): Promise<boolean> {
  const leitores = { agy: modelosAgy, opencode: modelosOpencode };
  const achou = await Promise.all((["agy", "opencode"] as const).map(async (id) => {
    const cfg = getSettings().engines[id];
    if (!cfg.enabled) return false;
    try {
      const r = await invoke<{ stdout: string }>("run_capture", {
        program: cfg.program || id, args: ["models"], cwd: null, env: parseEnv(cfg.env, home), remote: null,
      });
      const lista = leitores[id](r.stdout);
      if (lista.length) cacheModels(id, lista);
      return lista.length > 0;
    } catch {
      return false; // agente não instalado: o seletor fica só com "Padrão"
    }
  }));
  return achou.includes(true);
}
