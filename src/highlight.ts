import hljs from "highlight.js/lib/common";

const BY_EXT: Record<string, string> = {
  ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
  js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
  rs: "rust", py: "python", go: "go", java: "java", kt: "kotlin", kts: "kotlin",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp", rb: "ruby", php: "php",
  swift: "swift", lua: "lua", r: "r", pl: "perl", sql: "sql",
  sh: "bash", bash: "bash", zsh: "bash", fish: "bash",
  json: "json", jsonc: "json", jsonl: "json", yml: "yaml", yaml: "yaml", toml: "ini", ini: "ini", conf: "ini", env: "ini",
  md: "markdown", mdx: "markdown", html: "xml", htm: "xml", xml: "xml", svg: "xml", vue: "xml",
  css: "css", scss: "scss", less: "less", graphql: "graphql", gql: "graphql", diff: "diff", patch: "diff",
  makefile: "makefile", dockerfile: "bash",
};

export function langFromPath(path?: string): string | undefined {
  if (!path) return undefined;
  const base = path.split(/[\\/]/).pop()!.toLowerCase();
  if (base === "dockerfile" || base === "makefile") return BY_EXT[base];
  const ext = base.includes(".") ? base.split(".").pop()! : "";
  return BY_EXT[ext];
}

export function normalizeLang(lang?: string): string | undefined {
  if (!lang) return undefined;
  const l = lang.toLowerCase();
  if (hljs.getLanguage(l)) return l;
  return BY_EXT[l];
}

function escape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Colore o código inteiro e devolve o HTML de cada linha (spans reabertos por linha). */
export function highlightLines(code: string, lang?: string): string[] {
  let html: string;
  try {
    html = lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value : escape(code);
  } catch {
    html = escape(code);
  }
  const lines: string[] = [];
  const stack: string[] = [];
  let cur = "";
  for (const part of html.split(/(<span[^>]*>|<\/span>|\n)/)) {
    if (!part) continue;
    if (part === "\n") {
      cur += "</span>".repeat(stack.length);
      lines.push(cur);
      cur = stack.join("");
    } else if (part.startsWith("<span")) {
      stack.push(part);
      cur += part;
    } else if (part === "</span>") {
      stack.pop();
      cur += part;
    } else cur += part;
  }
  lines.push(cur + "</span>".repeat(stack.length));
  return lines;
}

export function highlightBlock(code: string, lang?: string): string {
  return highlightLines(code, lang).join("\n");
}
