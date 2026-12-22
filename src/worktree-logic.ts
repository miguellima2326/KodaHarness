/**
 * Preparação do worktree (specs/006): o que copiar, como instalar, como rodar e limpar,
 * portas por worktree e leitura da saída do terminal. Puro (testado direto no Node).
 */

export type Preparacao = { copiar: string[]; preparar: string; rodar: string; limpar: string };
export type Origem = "repositorio" | "koda" | "sugerida";

export const COPIAR_PADRAO = [".env*"];
export const ARQUIVO_REPO = ".koda/worktree.json";

/** Arquivos que denunciam o gerenciador do projeto, em ordem de preferência. */
export const SINAIS = ["pnpm-lock.yaml", "bun.lock", "bun.lockb", "yarn.lock", "package-lock.json", "package.json", "uv.lock", "poetry.lock", "requirements.txt", "Cargo.lock", "Cargo.toml", "go.sum", "go.mod"];

/** Sugere a preparação pelos arquivos da raiz (e pelos scripts do package.json, se houver). */
export function sugerir(arquivos: string[], packageJson?: string, windows = false): Preparacao {
  const tem = (f: string) => arquivos.includes(f);
  let scripts: Record<string, string> = {};
  try { scripts = JSON.parse(packageJson ?? "{}").scripts ?? {}; } catch { /* package.json inválido */ }
  const script = scripts.dev ? "dev" : scripts.start ? "start" : "";
  // Vite e Astro ignoram PORT: recebem a porta do worktree por --port.
  const porta = /\b(vite|astro)\b/.test(scripts[script] ?? "") ? (windows ? " --port $env:KODA_PORT" : " --port $KODA_PORT") : "";
  const node = (pm: string, install: string) => {
    if (!script) return { preparar: install, rodar: "" };
    const base = `${pm} ${pm === "npm" || pm === "bun" ? "run " : ""}${script}`.replace("npm run start", "npm start");
    return { preparar: install, rodar: base + (porta && pm === "npm" ? " --" + porta : porta) };
  };
  let p = { preparar: "", rodar: "" };
  if (tem("pnpm-lock.yaml")) p = node("pnpm", "pnpm install");
  else if (tem("bun.lock") || tem("bun.lockb")) p = node("bun", "bun install");
  else if (tem("yarn.lock")) p = node("yarn", "yarn install");
  else if (tem("package-lock.json")) p = node("npm", "npm ci");
  else if (tem("package.json")) p = node("npm", "npm install");
  else if (tem("uv.lock")) p = { preparar: "uv sync", rodar: "" };
  else if (tem("poetry.lock")) p = { preparar: "poetry install", rodar: "" };
  else if (tem("requirements.txt"))
    p = { preparar: windows ? "python -m venv .venv; .venv\\Scripts\\pip install -r requirements.txt" : "python3 -m venv .venv && .venv/bin/pip install -r requirements.txt", rodar: "" };
  else if (tem("Cargo.lock") || tem("Cargo.toml")) p = { preparar: "cargo fetch", rodar: "" };
  else if (tem("go.sum") || tem("go.mod")) p = { preparar: "go mod download", rodar: "" };
  return { copiar: [...COPIAR_PADRAO], preparar: p.preparar, rodar: p.rodar, limpar: "" };
}

/** Caminho a copiar: relativo, dentro do repositório, só caracteres seguros (curingas * e ? no nome). */
export function caminhoValido(p: string): boolean {
  const t = p.trim();
  if (!t || t.startsWith("/") || t.startsWith("\\") || /^[A-Za-z]:/.test(t)) return false;
  if (t.split(/[\\/]/).some((s) => s === ".." || s === "")) return false;
  return /^[\w.*?@+\-/]+$/.test(t);
}

const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(caminhoValido) : []);
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Lê o `.koda/worktree.json` do repositório (campos ausentes ficam vazios). */
export function lerArquivoRepo(t: string): Preparacao | null {
  let j: any;
  try { j = JSON.parse(t); } catch { return null; }
  if (!j || typeof j !== "object") return null;
  return { copiar: lista(j.copiar ?? j.copy), preparar: texto(j.preparar ?? j.setup), rodar: texto(j.rodar ?? j.run), limpar: texto(j.limpar ?? j.cleanup) };
}

export function paraArquivoRepo(p: Preparacao): string {
  return JSON.stringify({ copiar: p.copiar.filter(caminhoValido), preparar: p.preparar, rodar: p.rodar, limpar: p.limpar }, null, 2) + "\n";
}

/** O arquivo do repositório vale mais que o guardado no Koda, que vale mais que a sugestão (FR-007). */
export function escolher(repo: Preparacao | null, koda: Preparacao | undefined, sugerida: Preparacao): { prep: Preparacao; origem: Origem } {
  if (repo) return { prep: repo, origem: "repositorio" };
  if (koda) return { prep: koda, origem: "koda" };
  return { prep: sugerida, origem: "sugerida" };
}

/* ---------------- portas ---------------- */

export const PORTA_BASE = 4100;
export const PASSO_PORTA = 10;

/** Porta estável por worktree: a mesma de antes, ou a primeira livre (FR-005). */
export function portaPara(caminho: string, mapa: Record<string, number>): { porta: number; mapa: Record<string, number> } {
  if (mapa[caminho]) return { porta: mapa[caminho], mapa };
  const usadas = new Set(Object.values(mapa));
  let porta = PORTA_BASE;
  while (usadas.has(porta)) porta += PASSO_PORTA;
  return { porta, mapa: { ...mapa, [caminho]: porta } };
}

/** Prefixa o comando com PORT e KODA_PORT (sh ou PowerShell). */
export function comandoComPorta(cmd: string, porta: number, powershell: boolean): string {
  return powershell ? `$env:PORT=${porta}; $env:KODA_PORT=${porta}; ${cmd}` : `export PORT=${porta} KODA_PORT=${porta}; ${cmd}`;
}

/* ---------------- saída do terminal ---------------- */

/** Comando seguido de um marcador com o código de saída, para o Koda saber quando terminou. */
export function comMarcador(cmd: string, marca: string, powershell: boolean): string {
  return powershell
    ? `${cmd}; echo "[koda:${marca}] terminou com código $(if ($?) {0} else {1})"`
    : `${cmd}; echo "[koda:${marca}] terminou com código $?"`;
}

const SEM_ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(\x07|\x1b\\)/g;
export const limparAnsi = (t: string) => t.replace(SEM_ANSI, "");

/** Código de saída do marcador, se ele já apareceu na saída. (O comando ecoado tem `$?`, não número.) */
export function lerMarcador(saida: string, marca: string): number | null {
  const m = new RegExp(`\\[koda:${marca}\\] terminou com código (\\d+)`).exec(limparAnsi(saida));
  return m ? Number(m[1]) : null;
}

/** Endereços locais na saída do servidor ("Local: http://localhost:5173/"). */
export function urlsLocais(saida: string): string[] {
  const out = new Set<string>();
  for (const m of limparAnsi(saida).matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):\d{2,5}(?:\/[^\s'"<>)]*)?/g)) {
    out.add(m[0].replace(/\/\/(0\.0\.0\.0|\[::1?\])/, "//localhost").replace(/[.,;]+$/, ""));
  }
  return [...out];
}

/** Na máquina remota, "localhost" é a máquina remota: troca pelo endereço dela. */
export function urlParaAbrir(url: string, hostRemoto?: string): string {
  return hostRemoto ? url.replace(/\/\/(localhost|127\.0\.0\.1)/, `//${hostRemoto}`) : url;
}

/** Host de um alvo ssh ("eu@pc:2222" → "pc"). */
export const hostDoAlvo = (alvo: string) => alvo.replace(/^[^@]*@/, "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
