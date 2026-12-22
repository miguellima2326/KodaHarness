/**
 * Máquinas remotas: cadastro (nas configurações) e tradução de `ssh://<id>/<caminho>`
 * para o que o Rust precisa ({ target, path }). Ver specs/002-agentes-remotos-ssh.
 */
import { invoke } from "@tauri-apps/api/core";
import { getSettings, updateSettings } from "./settings";
import { lerTeste, separar, tipoDoErro, type Sondagem, type TipoTeste } from "./remote-logic";

export type Maquina = {
  id: string;
  name: string;
  target: string;
  path?: string;
  home?: string;
  os?: string;
  bins?: Record<string, string>;
  testedAt?: number;
  lastDir?: string;
};

export type RemoteOpts = { target: string; path?: string };

export const maquinas = (): Maquina[] => getSettings().machines ?? [];
export const maquina = (id?: string) => (id ? maquinas().find((m) => m.id === id) : undefined);

export function salvarMaquina(m: Maquina) {
  updateSettings((s) => {
    const lista = s.machines ?? [];
    const i = lista.findIndex((x) => x.id === m.id);
    return { ...s, machines: i < 0 ? [...lista, m] : lista.map((x) => (x.id === m.id ? m : x)) };
  });
}

export function removerMaquina(id: string) {
  updateSettings((s) => ({ ...s, machines: (s.machines ?? []).filter((m) => m.id !== id) }));
}

/** Pasta da sessão → caminho real + opções do ssh (null = local). Lança erro se a máquina foi removida. */
export function remoteDe(pasta: string): { path: string; remote: RemoteOpts | null; maquina?: Maquina } {
  const { machineId, path } = separar(pasta);
  if (!machineId) return { path, remote: null };
  const m = maquina(machineId);
  if (!m) throw new Error("Esta sessão é de uma máquina que foi removida das Configurações.");
  return { path, remote: { target: m.target, path: m.path || undefined }, maquina: m };
}

/** Nome amigável da máquina de uma pasta (ou null se for local). */
export function rotuloDaPasta(pasta: string): string | null {
  const { machineId } = separar(pasta);
  if (!machineId) return null;
  return maquina(machineId)?.name ?? "máquina removida";
}

export type ResultadoTeste =
  | ({ tipo: "ok" } & Sondagem)
  | { tipo: Exclude<TipoTeste, "ok">; mensagem: string };

type Raw = { code: number | null; stdout: string; stderr: string };

/** Testa a conexão e, se der certo, atualiza o cadastro com o que foi encontrado (FR-002). */
export async function testarMaquina(m: Maquina): Promise<ResultadoTeste> {
  let r: Raw;
  try {
    r = await invoke<Raw>("remote_probe", { target: m.target });
  } catch (e) {
    return { tipo: "erro", mensagem: String(e) };
  }
  if (r.code === null) return { tipo: "nao-respondeu", mensagem: "A máquina demorou demais para responder." };
  const s = r.code === 0 ? lerTeste(r.stdout) : null;
  if (!s) return tipoDoErro(r.stderr || r.stdout) as ResultadoTeste;
  if (!/^Linux\b/.test(s.os)) return { tipo: "nao-suportado", mensagem: `Por enquanto só máquinas Linux são suportadas (esta é ${s.os || "desconhecida"}).` };
  salvarMaquina({ ...m, os: s.os, home: s.home, path: s.path, bins: s.bins, testedAt: Date.now() });
  return { tipo: "ok", ...s };
}

export type ChavesDoHost = { host: string; lines: string[]; fingerprints: string[] };

export const chavesDoHost = (target: string) => invoke<ChavesDoHost>("remote_host_keys", { target });
export const confiarChaves = (lines: string[]) => invoke<void>("trust_host_keys", { lines });

/** Subpastas (não ocultas) de uma pasta da máquina remota, em ordem alfabética. */
export async function listarPastas(m: Maquina, path: string): Promise<string[]> {
  const r = await invoke<Raw>("run_capture", {
    program: "find", args: [path, "-mindepth", "1", "-maxdepth", "1", "-type", "d", "-not", "-name", ".*", "-printf", "%f\\n"],
    cwd: null, env: null, remote: { target: m.target, path: m.path || undefined },
  });
  if (r.code !== 0 && !r.stdout) throw new Error(tipoDoErro(r.stderr).mensagem);
  return r.stdout.split("\n").filter(Boolean).sort((a, b) => a.localeCompare(b));
}

/** Pasta para exibir: `~/…` relativo à pasta pessoal de onde ela está. */
export function pastaParaExibir(pasta: string, homeLocal: string): string {
  const { machineId, path } = separar(pasta);
  const casa = machineId ? maquina(machineId)?.home ?? "" : homeLocal;
  return casa && path.startsWith(casa) ? "~" + path.slice(casa.length) : path;
}
