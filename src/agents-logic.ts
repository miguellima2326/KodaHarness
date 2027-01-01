/**
 * Lógica pura dos agentes: receitas oficiais de instalação/login, situação de cada agente,
 * leitura das listas de MCP e argumentos de `mcp add`. Ver specs/003-agentes-por-igual.
 * Sem imports de runtime: os testes rodam direto no Node.
 */

export type Agente = "claude" | "codex" | "opencode" | "agy";
export const AGENTES: Agente[] = ["claude", "codex", "opencode", "agy"];

export type Receita = {
  instalar: { unix: string; windows: string };
  precisa?: "npm";
  entrar: string;
  entrarOpcional?: boolean;
  docs: string;
};

/** Comandos oficiais (research §1). */
export const RECEITAS: Record<Agente, Receita> = {
  claude: {
    instalar: { unix: "curl -fsSL https://claude.ai/install.sh | bash", windows: "irm https://claude.ai/install.ps1 | iex" },
    entrar: "claude auth login",
    docs: "https://docs.claude.com/en/docs/claude-code/setup",
  },
  codex: {
    instalar: { unix: "npm uninstall -g @zed-industries/codex-acp; npm i -g @openai/codex @agentclientprotocol/codex-acp", windows: "npm uninstall -g @zed-industries/codex-acp; npm i -g @openai/codex @agentclientprotocol/codex-acp" },
    precisa: "npm",
    entrar: "codex login",
    docs: "https://developers.openai.com/codex/cli",
  },
  opencode: {
    instalar: { unix: "curl -fsSL https://opencode.ai/install | bash", windows: "npm i -g opencode-ai" },
    entrar: "opencode auth login",
    entrarOpcional: true,
    docs: "https://opencode.ai/docs",
  },
  agy: {
    instalar: { unix: "curl -fsSL https://antigravity.google/cli/install.sh | bash", windows: "irm https://antigravity.google/cli/install.ps1 | iex" },
    entrar: "agy login",
    docs: "https://antigravity.google/docs/getting-started?tab=cli",
  },
};

// O pacote antigo foi descontinuado e usa o mesmo nome de programa: sai antes.
export const ADAPTADOR_CODEX = "npm uninstall -g @zed-industries/codex-acp; npm i -g @agentclientprotocol/codex-acp";

export function comandoInstalar(a: Agente, windows: boolean, s?: Sondagem): string {
  if (a === "codex" && s?.bin && !s.adaptador) return ADAPTADOR_CODEX;
  return windows ? RECEITAS[a].instalar.windows : RECEITAS[a].instalar.unix;
}

export function comandoEntrar(a: Agente, s?: Sondagem): string {
  // agy antigo não tem `login`: o login acontece ao abrir o agy pela primeira vez.
  if (a === "agy" && s?.loginAntigo) return "agy";
  return RECEITAS[a].entrar;
}

export type Estado = "nao-instalado" | "falta-adaptador" | "falta-entrar" | "pronto";

export type Sondagem = {
  bin: string | null;
  /** Codex: o adaptador ACP que o Koda usa. */
  adaptador?: string | null;
  npm?: boolean;
  status?: { code: number | null; stdout: string; stderr: string };
  /** agy sem o subcomando `login`. */
  loginAntigo?: boolean;
};

export type Situacao = { estado: Estado; detalhe: string };

const MODO_CLAUDE: Record<string, string> = { "claude.ai": "assinatura do Claude", console: "conta da API", apiKey: "chave de API", "api-key": "chave de API" };

/** Situação de um agente a partir do que foi encontrado (research §1). */
export function situacao(a: Agente, s: Sondagem): Situacao {
  if (!s.bin) return { estado: "nao-instalado", detalhe: s.npm === false && RECEITAS[a].precisa === "npm" ? "precisa do Node.js (npm)" : "" };
  const st = s.status;
  const txt = st ? `${st.stdout}\n${st.stderr}` : "";
  switch (a) {
    case "claude": {
      try {
        const j = JSON.parse(st?.stdout || "");
        if (j.loggedIn) return { estado: "pronto", detalhe: MODO_CLAUDE[j.authMethod] ?? j.authMethod ?? "" };
      } catch { /* saída não é JSON */ }
      return { estado: "falta-entrar", detalhe: "" };
    }
    case "codex": {
      if (!s.adaptador) return { estado: "falta-adaptador", detalhe: "o Koda conversa com o Codex por um adaptador (codex-acp)" };
      if (st?.code === 0 && /logged in/i.test(txt)) {
        const d = /ChatGPT/i.test(txt) ? "conta ChatGPT" : /API key/i.test(txt) ? "chave de API" : "";
        return { estado: "pronto", detalhe: d };
      }
      return { estado: "falta-entrar", detalhe: "" };
    }
    case "opencode": {
      if (!st || st.code !== 0) return { estado: "pronto", detalhe: "" };
      const semConta = /No authenticated integrations|no credentials/i.test(txt);
      return { estado: "pronto", detalhe: semConta ? "sem conta: só os modelos grátis" : "conta conectada" };
    }
    case "agy": {
      if (s.loginAntigo) return { estado: "pronto", detalhe: "o login acontece no primeiro uso" };
      if (st?.code === 0) return { estado: "pronto", detalhe: "conta Google" };
      return { estado: "falta-entrar", detalhe: "" };
    }
  }
}

/** agy sem `login` responde "unexpected argument". */
export const agyLoginAntigo = (stderr: string) => /unexpected argument "?login/i.test(stderr);

/* ---------------- modelos do Claude ---------------- */

export type OpcaoModelo = { id: string; label: string; hint?: string };

/** Lista de modelos que o CLI do Claude devolve no `initialize`, com as versões (Opus 5.6, Sonnet 5.5…). */
export function modelosClaude(models: unknown): OpcaoModelo[] {
  if (!Array.isArray(models)) return [];
  return models
    .filter((m) => m && typeof m.value === "string")
    .map((m) => {
      if (m.value === "default") {
        const nome = /^([^·]+)·/.exec(m.description ?? "")?.[1]?.trim();
        return { id: "default", label: nome ? `Padrão (${nome})` : "Padrão", hint: "O modelo configurado no Claude Code" };
      }
      return { id: m.value, label: m.displayName || m.value, hint: m.description || undefined };
    });
}

/* ---------------- MCP ---------------- */

export type Tom = "ok" | "warn" | "bad" | "idle";
export type ServidorMcp = { nome: string; tipo: "comando" | "web" | ""; destino: string; estado: string; tom: Tom; removivel: boolean };

const ESTADO_MCP: Record<string, string> = {
  connected: "Conectado", "needs authentication": "Precisa de login", "failed to connect": "Falha ao conectar", failed: "Falha ao conectar",
  pending: "Aguardando", "pending approval": "Aguardando aprovação", "not configured": "Não configurado", disabled: "Desativado", enabled: "Ativado", not_logged_in: "Precisa de login", logged_in: "Conectado",
};
const traduz = (s: string) => {
  const t = s.trim();
  if (/^not checked/i.test(t)) return "Não verificado (pasta não confiável)";
  return ESTADO_MCP[t.toLowerCase()] ?? t;
};
const tipoDe = (destino: string): ServidorMcp["tipo"] => (/^https?:\/\//.test(destino) ? "web" : destino ? "comando" : "");

/** Tira o " (HTTP)" que o Claude põe no fim e o "-" dos servidores sem endereço. */
const limpaDestino = (d: string) => d.replace(/\s*-$/, "").replace(/\s*\((HTTP|SSE|stdio)\)$/i, "").trim();

/** `claude mcp list`: "nome: destino - ✔ Connected". */
export function mcpClaude(text: string): ServidorMcp[] {
  const out: ServidorMcp[] = [];
  for (const line of text.split("\n")) {
    const m = /^(.+?): (.+) - (.+)$/.exec(line.trim());
    if (!m) continue;
    const st = m[3].trim();
    const tom: Tom = st.startsWith("✔") ? "ok" : st.startsWith("!") ? "warn" : st.startsWith("✗") ? "bad" : "idle";
    out.push({
      nome: m[1], destino: limpaDestino(m[2]), tipo: tipoDe(limpaDestino(m[2])), estado: traduz(st.replace(/^[✔✗!⏸-]\s*/, "")), tom,
      removivel: !m[1].startsWith("claude.ai ") && !m[1].startsWith("plugin:"),
    });
  }
  return out;
}

/** `codex mcp list --json`. */
export function mcpCodex(text: string): ServidorMcp[] {
  let lista: any[];
  // Às vezes vem um aviso antes do JSON.
  const i = text.search(/^\s*\[/m);
  try { lista = JSON.parse(i < 0 ? text : text.slice(i)); } catch { return []; }
  if (!Array.isArray(lista)) return [];
  return lista.map((s) => {
    const t = s.transport ?? {};
    const destino = t.url ?? [t.command, ...(t.args ?? [])].filter(Boolean).join(" ");
    let estado = "Configurado", tom: Tom = "idle";
    if (s.enabled === false) estado = "Desativado";
    else if (s.auth_status === "not_logged_in") { estado = "Precisa de login"; tom = "warn"; }
    else if (s.auth_status && s.auth_status !== "unsupported") { estado = "Conectado"; tom = "ok"; }
    return { nome: s.name, destino, tipo: tipoDe(destino), estado, tom, removivel: true };
  });
}

/** `opencode mcp list`: "⚠  Neon  needs authentication". */
export function mcpOpencode(text: string): ServidorMcp[] {
  const out: ServidorMcp[] = [];
  for (const bruta of text.replace(/\r/g, "").split("\n")) {
    const l = bruta.trim();
    if (!l || /No MCP servers/i.test(l)) continue;
    const m = /^(\S)\s+(.+)$/u.exec(l);
    if (!m || /[\w]/.test(m[1])) continue;
    const [nome, ...resto] = m[2].split(/\s{2,}/);
    const s = m[1];
    const tom: Tom = /[✓✔●]/.test(s) ? "ok" : /[⚠!]/.test(s) ? "warn" : /[✗✘×]/.test(s) ? "bad" : "idle";
    out.push({ nome: nome.trim(), destino: "", tipo: "", estado: traduz(resto.join(" ")), tom, removivel: true });
  }
  return out;
}

/** `agy mcp list`: tabela de largura fixa com cabeçalho NAME TYPE STATUS COMMAND/URL. */
export function mcpAgy(text: string): ServidorMcp[] {
  const linhas = text.replace(/\r/g, "").split("\n");
  const h = linhas.findIndex((l) => /^NAME\s+TYPE\s+STATUS/.test(l));
  if (h < 0) return [];
  const cab = linhas[h];
  const col = (n: string) => cab.indexOf(n);
  const [cT, cS, cD] = [col("TYPE"), col("STATUS"), col("COMMAND")];
  return linhas.slice(h + 1).filter((l) => l.trim()).map((l) => {
    const nome = l.slice(0, cT).trim(), estado = l.slice(cS, cD).trim(), destino = l.slice(cD).trim();
    return {
      nome, destino, tipo: tipoDe(destino), estado: traduz(estado),
      tom: (estado === "enabled" ? "ok" : "idle") as Tom, removivel: true,
    };
  });
}

export type NovoServidorMcp = { nome: string; tipo: "comando" | "web"; comando: string; url: string; env: Record<string, string> };

/** Divide uma linha de comando respeitando aspas simples e duplas. */
export function dividirComando(s: string): string[] {
  const out: string[] = [];
  let cur = "", q: string | null = null, tem = false;
  for (const c of s) {
    if (q) { if (c === q) q = null; else cur += c; continue; }
    if (c === '"' || c === "'") { q = c; tem = true; continue; }
    if (/\s/.test(c)) { if (cur || tem) out.push(cur); cur = ""; tem = false; continue; }
    cur += c;
  }
  if (cur || tem) out.push(cur);
  return out;
}

export function validarMcp(n: NovoServidorMcp): string | null {
  if (!/^[\w.-]+$/.test(n.nome)) return "Use só letras, números, ponto, hífen ou sublinhado no nome.";
  if (n.tipo === "web" && !/^https?:\/\/\S+$/.test(n.url.trim())) return "Informe um endereço começando com http:// ou https://.";
  if (n.tipo === "comando" && !dividirComando(n.comando).length) return "Informe o comando (ex.: npx -y @pacote/mcp).";
  return null;
}

/** Argumentos de `mcp add` de cada agente (research §3). */
export function argsAdd(a: Agente, n: NovoServidorMcp, escopoClaude = "user"): string[] {
  const env = Object.entries(n.env).map(([k, v]) => `${k}=${v}`);
  const cmd = dividirComando(n.comando);
  const url = n.url.trim();
  switch (a) {
    case "claude":
      return n.tipo === "web"
        ? ["mcp", "add", "--scope", escopoClaude, "--transport", "http", n.nome, url]
        : ["mcp", "add", "--scope", escopoClaude, ...env.flatMap((e) => ["-e", e]), n.nome, "--", ...cmd];
    case "codex":
      return n.tipo === "web" ? ["mcp", "add", n.nome, "--url", url] : ["mcp", "add", n.nome, ...env.flatMap((e) => ["--env", e]), "--", ...cmd];
    case "opencode":
      return n.tipo === "web"
        ? ["mcp", "add", "--global", "--url", url, n.nome]
        : ["mcp", "add", "--global", ...env.flatMap((e) => ["--env", e]), n.nome, "--", ...cmd];
    case "agy":
      return n.tipo === "web" ? ["mcp", "add", n.nome, url] : ["mcp", "add", ...env.flatMap((e) => ["-e", e]), n.nome, "--", ...cmd];
  }
}

export function argsRemover(a: Agente, nome: string): string[] | null {
  return a === "opencode" ? null : ["mcp", "remove", nome];
}

/** Shell: aspas simples seguras. */
const aspas = (s: string) => /^[\w.@/-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;

/** Comando para entrar na conta de um servidor MCP, no terminal embutido. null: o agente não tem. */
export function comandoLoginMcp(a: Agente, s: ServidorMcp): string | null {
  switch (a) {
    case "claude": return s.nome.startsWith("claude.ai ") ? null : "claude";
    case "codex": return `codex mcp login ${aspas(s.nome)}`;
    case "opencode": return `opencode mcp auth ${aspas(s.nome)}`;
    case "agy": return null;
  }
}

/** O Codex faz o login do servidor web já no `mcp add`: precisa rodar no terminal. */
export const addNoTerminal = (a: Agente, n: NovoServidorMcp) => a === "codex" && n.tipo === "web";

/** Junta argumentos numa linha de shell. */
export const linhaDeComando = (prog: string, args: string[]) => [prog, ...args].map(aspas).join(" ");

/** OpenCode não tem `mcp remove`: o Koda tira a chave nos dois formatos de configuração. */
export const chavesOpencode = (nome: string) => [["mcp", nome], ["mcp", "servers", nome]];

/** Lê `variavel=valor` por linha. */
export function lerEnv(texto: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const l of texto.split("\n")) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/* ---------------- skills do Antigravity ---------------- */

export type Comando = { name: string; description?: string };

/** Frontmatter simples de um SKILL.md. */
export function lerSkill(texto: string): Comando | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto);
  if (!m) return null;
  const campo = (k: string) => {
    const r = new RegExp(`^${k}:\\s*(.*)$`, "m").exec(m[1]);
    return r ? r[1].trim().replace(/^(["'])(.*)\1$/, "$2") : "";
  };
  const name = campo("name");
  if (!name) return null;
  const d = campo("description");
  return { name, description: d ? (d.length > 140 ? d.slice(0, 137) + "…" : d) : undefined };
}

/** Saída do script de skills: blocos "@@KODA_SKILL <caminho>" seguidos do início do arquivo. O primeiro nome ganha. */
export function lerSkills(saida: string): Comando[] {
  const vistos = new Map<string, Comando>();
  for (const bloco of saida.split(/^@@KODA_SKILL .*$/m).slice(1)) {
    const c = lerSkill(bloco.replace(/^\r?\n/, ""));
    if (c && !vistos.has(c.name)) vistos.set(c.name, c);
  }
  return [...vistos.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------------- comandos "/" do OpenCode ---------------- */

/** Caminho da API do OpenCode para uma pasta (a pasta vai codificada: pode ter espaço e acento). */
export const caminhoApiOpencode = (oque: "command" | "skill", pasta: string) =>
  `/api/${oque}?location%5Bdirectory%5D=${encodeURIComponent(pasta)}`;

/**
 * Junta as respostas de `/api/command` e `/api/skill` na mesma lista que o OpenCode manda pelo ACP:
 * comandos, `compact` e skills (pelo id). null: alguma das respostas não é a lista esperada.
 */
export function comandosOpencode(comandos: string, skills: string): Comando[] | null {
  const ler = (texto: string): any[] | null => {
    try { const d = JSON.parse(texto)?.data; return Array.isArray(d) ? d : null; } catch { return null; }
  };
  const cmds = ler(comandos), sks = ler(skills);
  if (!cmds || !sks) return null;
  const vistos = new Map<string, Comando>();
  const por = (name: unknown, d: unknown) => {
    if (typeof name !== "string" || !name || vistos.has(name)) return;
    vistos.set(name, { name, description: typeof d === "string" && d ? (d.length > 140 ? d.slice(0, 137) + "…" : d) : undefined });
  };
  for (const c of cmds) por(c?.name, c?.description);
  por("compact", "Compact the session"); // o ACP acrescenta este; a API não lista
  for (const k of sks) por(k?.id ?? k?.name, k?.description);
  return [...vistos.values()];
}

/** Saída do `agy models`: uma linha "id<TAB>Nome" por modelo (o resto é mensagem de progresso). */
export function modelosAgy(saida: string): { id: string; label: string }[] {
  return saida.split(/\r?\n/).flatMap((linha) => {
    const m = /^([a-z0-9][\w.:/-]*)\t+(.+)$/i.exec(linha.trim());
    return m ? [{ id: m[1], label: m[2].trim() }] : [];
  });
}

/** No modo sem terminal o agy não pergunta: nega sozinho e ainda responde "SUCCESS". */
export function avisoNegadoAgy(negadas: unknown): string | undefined {
  if (!Array.isArray(negadas) || !negadas.length) return undefined;
  const nomes = [...new Set(negadas.map((n: any) => n?.display_name ?? n?.action ?? "uma ação"))].join(", ");
  return `O Antigravity negou sozinho: ${nomes}. Por aqui ele não consegue pedir permissão. Para liberar, escolha "Sem travas" abaixo (aprova tudo) ou crie uma regra em permissions.allow no settings.json do agy, e mande a mensagem de novo.`;
}

/** `opencode models`: uma linha `provedor/modelo` por modelo. */
export function modelosOpencode(saida: string): { id: string; label: string }[] {
  return saida.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[\w.-]+\/[\w.:/-]+$/.test(l))
    .map((id) => ({ id, label: id.replace(/^opencode\//, "") }));
}
