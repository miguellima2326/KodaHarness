// Cores do Koda a partir do que a pessoa escolheu (specs/023). Puro e testado.

export type CorPronta = "limao" | "menta" | "ambar" | "lilas" | "azul" | "turquesa" | "rosa" | "neve";
export type Tema = "escuro" | "claro" | "sistema";
/** O que está na tela: "sistema" já resolvido. */
export type Modo = "escuro" | "claro";
/** `cor` é o nome de uma cor pronta ou um código `#rrggbb`. */
export type Aparencia = { cor: string; tema: Tema; tomEscuro: TomEscuro; tomClaro: TomClaro };

export type TomEscuro = "grafite" | "preto" | "azulado";
export type TomClaro = "branco" | "cinza" | "creme";
export type Tom = TomEscuro | TomClaro;
type InfoTom = { nome: string; modo: Modo; fundos: string[] };
/** `fundos`: `--bg`, `--panel`, `--panel-2` e `--panel-3` do App.css, onde aparece texto (um teste compara). */
export const TONS: Record<Tom, InfoTom> = {
  grafite: { nome: "Grafite", modo: "escuro", fundos: ["#121316", "#17181c", "#1d1e23", "#24252b"] },
  preto: { nome: "Preto", modo: "escuro", fundos: ["#000000", "#0b0b0d", "#141417", "#1d1d21"] },
  azulado: { nome: "Azulado", modo: "escuro", fundos: ["#0f141c", "#141a24", "#1a212d", "#222b39"] },
  branco: { nome: "Branco", modo: "claro", fundos: ["#f7f7f9", "#ffffff", "#f1f2f5", "#e7e8ed"] },
  cinza: { nome: "Cinza", modo: "claro", fundos: ["#e8e9ed", "#f3f4f6", "#e6e7eb", "#dddfe4"] },
  creme: { nome: "Creme", modo: "claro", fundos: ["#f8f5ea", "#fefcf4", "#f3efe0", "#e9e4d1"] },
};
export const tonsDo = (modo: Modo) => (Object.keys(TONS) as Tom[]).filter((t) => TONS[t].modo === modo);
export const tomDe = (a: Aparencia, modo: Modo): Tom => (modo === "claro" ? a.tomClaro : a.tomEscuro);

type Pronta = { nome: string; cor: string; clara: string };
export const PRONTAS: Record<CorPronta, Pronta> = {
  limao: { nome: "Limão (Koda)", cor: "#b6f23c", clara: "#cdf77a" },
  menta: { nome: "Menta", cor: "#7fe0b8", clara: "#a8ecd0" },
  ambar: { nome: "Âmbar", cor: "#f2c25c", clara: "#f6d48a" },
  lilas: { nome: "Lilás", cor: "#c3a6f0", clara: "#d7c4f5" },
  azul: { nome: "Azul", cor: "#8ab4f0", clara: "#b0ccf6" },
  turquesa: { nome: "Turquesa", cor: "#7fd4d0", clara: "#a8e3e0" },
  rosa: { nome: "Rosa", cor: "#f29ac0", clara: "#f7bcd6" },
  neve: { nome: "Neve", cor: "#dfe1e6", clara: "#f1f2f5" },
};

export const APARENCIA_PADRAO: Aparencia = { cor: "limao", tema: "escuro", tomEscuro: "grafite", tomClaro: "branco" };

const ehPronta = (v: unknown): v is CorPronta => Object.keys(PRONTAS).includes(v as string);

/** Aceita `#7fe0b8`, `7FE0B8` e `#7eb`; devolve `#rrggbb` minúsculo, ou null. */
export function lerCodigo(texto: string): string | null {
  const h = texto.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(h)) return `#${h}`;
  return /^[0-9a-f]{3}$/.test(h) ? `#${[...h].map((c) => c + c).join("")}` : null;
}

function lerCor(cor: unknown, antigo: unknown) {
  if (ehPronta(cor)) return cor;
  if (typeof cor === "string") return lerCodigo(cor) ?? APARENCIA_PADRAO.cor;
  return ehPronta(antigo) ? antigo : APARENCIA_PADRAO.cor;
}

/** Configuração guardada → aparência válida, campo a campo. `antigo` é o `accent` de antes da 023. */
export function lerAparencia(guardado: unknown, antigo?: unknown): Aparencia {
  const g = (guardado ?? {}) as Record<string, unknown>;
  const tema = (["escuro", "claro", "sistema"] as const).find((t) => t === g.tema) ?? APARENCIA_PADRAO.tema;
  const tom = (modo: Modo, v: unknown) => tonsDo(modo).find((t) => t === v) ?? tomDe(APARENCIA_PADRAO, modo);
  return {
    cor: lerCor(g.cor, antigo), tema,
    tomEscuro: tom("escuro", g.tomEscuro) as TomEscuro, tomClaro: tom("claro", g.tomClaro) as TomClaro,
  };
}

export const codigoDa = (cor: string) => (ehPronta(cor) ? PRONTAS[cor].cor : lerCodigo(cor) ?? PRONTAS.limao.cor);

/* ---------- contas de cor ---------- */
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/** `quanto` de 0 (só a) a 1 (só b). */
export const misturar = (a: string, b: string, quanto: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * quanto));
};

function luz(h: string) {
  const [r, g, b] = rgb(h).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste da WCAG: de 1 (iguais) a 21 (preto e branco). */
export function contraste(a: string, b: string) {
  const [x, y] = [luz(a), luz(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const GRAFITE = "#17181c";
const TEXTO = 4.5;
const MARCA = 3;

/** Grafite ou branco, o que ler melhor; preto quando nenhum dos dois chega ao mínimo. */
export function textoSobre(cor: string) {
  const melhor = contraste(cor, GRAFITE) >= contraste(cor, "#ffffff") ? GRAFITE : "#ffffff";
  return contraste(cor, melhor) >= TEXTO ? melhor : "#000000";
}

export type Hsv = { h: number; s: number; v: number };
export function paraHsv(cor: string): Hsv {
  const [r, g, b] = rgb(cor).map((v) => v / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round(h * 60) % 360, s: max ? Math.round((d / max) * 100) : 0, v: Math.round(max * 100) };
}
export function deHsv({ h, s, v }: Hsv) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return hex([f(5), f(3), f(1)]);
}

/* ---------- lista final ---------- */
/** Fundo suave mais forte pintado com o próprio destaque (etiquetas). */
const SUAVE = 0.12;

/** A mesma cor, clareada (ou escurecida, no claro) só o necessário para servir de texto em todos os fundos. */
export function legivel(cor: string, tom: Tom) {
  const { fundos, modo } = TONS[tom];
  const serve = (c: string) => fundos.every((f) => contraste(c, f) >= TEXTO && contraste(c, misturar(f, c, SUAVE)) >= TEXTO);
  const fim = modo === "claro" ? "#000000" : "#ffffff";
  for (let q = 0; q < 1; q += 0.02) {
    const c = misturar(cor, fim, q);
    if (serve(c)) return c;
  }
  return fim;
}

export type Cores = {
  /** A cor exata da pessoa: fundo de botões e rosto. */
  cheio: string;
  cheioHover: string;
  sobre: string;
  /** Contorno do que é cheio: igual a `cheio`, salvo quando ele some no fundo. */
  borda: string;
  /** Textos, ícones, bordas e foco. */
  texto: string;
  /** Links: um pouco mais afastado do fundo que `texto`. */
  textoForte: string;
  /** Traço do rosto dormindo, que é escuro nos dois temas. */
  dorme: string;
  /** "Deu certo": é o limão da marca só no escuro padrão; com outra cor não segue o destaque. */
  sucesso: string;
  /** Verde-claro dos programas do terminal, pela mesma regra. */
  verdeTerminal: string;
};

export function cores(a: Pick<Aparencia, "cor">, tom: Tom): Cores {
  const cheio = codigoDa(a.cor);
  const pronta = ehPronta(a.cor) ? PRONTAS[a.cor] : undefined;
  const sobre = textoSobre(cheio);
  const texto = legivel(cheio, tom);
  const claro = TONS[tom].modo === "claro";
  const escurecer = sobre === "#ffffff" || luz(cheio) > 0.9;
  const limao = cheio === PRONTAS.limao.cor;
  return {
    cheio, sobre, texto,
    cheioHover: pronta?.clara ?? misturar(cheio, escurecer ? "#000000" : "#ffffff", escurecer ? 0.14 : 0.25),
    borda: TONS[tom].fundos.every((f) => contraste(cheio, f) >= MARCA) ? cheio : texto,
    textoForte: claro ? misturar(texto, "#000000", 0.2) : pronta?.clara ?? misturar(texto, "#ffffff", 0.25),
    dorme: legivel(cheio, "grafite"),
    sucesso: claro ? "#17704a" : limao ? cheio : "#6fcf97",
    verdeTerminal: claro ? "#2f7d1f" : limao ? cheio : "#a5dfa0",
  };
}

/** Variáveis do `App.css`. As `-rgb` servem para transparência: `rgb(var(--accent-txt-rgb) / .3)`. */
export function variaveis(c: Cores): Record<string, string> {
  return {
    "--accent": c.cheio,
    "--accent-hover": c.cheioHover,
    "--accent-borda": c.borda,
    "--accent-anel": c.borda === c.cheio ? "transparent" : c.borda,
    "--on-accent": c.sobre,
    "--accent-txt": c.texto,
    "--accent-txt-2": c.textoForte,
    "--rosto-dorme": c.dorme,
    "--accent-txt-rgb": rgb(c.texto).join(" "),
    "--sucesso": c.sucesso,
    "--sucesso-rgb": rgb(c.sucesso).join(" "),
  };
}

/** Paleta dos programas do terminal. `brightGreen` vem de `cores()`. */
export const TERMINAL = {
  escuro: {
    black: "#26282e", brightBlack: "#676973", red: "#f0707f", brightRed: "#f48e99", green: "#8fd16a",
    yellow: "#f2c25c", brightYellow: "#f6d48a", blue: "#8ab4f0", brightBlue: "#a9c8f5",
    magenta: "#c3a6f0", brightMagenta: "#d7c4f5", cyan: "#7fd4d0", brightCyan: "#a6e3e0", white: "#d9dade", brightWhite: "#ffffff",
  },
  // No claro, "branco" também precisa aparecer: vira cinza-escuro, como nos outros terminais claros.
  claro: {
    black: "#24262c", brightBlack: "#646772", red: "#b8283b", brightRed: "#c9303f", green: "#2c6e1f",
    yellow: "#835500", brightYellow: "#936000", blue: "#2458ad", brightBlue: "#2f68c4",
    magenta: "#7a3cc0", brightMagenta: "#8a4bd1", cyan: "#1a6670", brightCyan: "#1f7480", white: "#555862", brightWhite: "#1b1c21",
  },
} satisfies Record<Modo, Record<string, string>>;

/* ---------- página do celular ---------- */
/** Cores da página do celular, com os nomes de `celular/pagina.css`. Só `#rrggbb` ou `#rrggbbaa`: o Rust recusa o resto. */
export function coresDoCelular(lidas: Record<string, string>, c: Cores, tom: Tom): Record<string, string> {
  // O build encurta `#000000` para `#000`.
  const v = Object.fromEntries(Object.entries(lidas).map(([k, x]) => [k, x.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3")]));
  const claro = TONS[tom].modo === "claro";
  return {
    bg: v["--bg"], panel: v["--panel"], "panel-2": v["--panel-2"], "panel-3": v["--panel-3"], line: v["--line"], linha: v["--line-2"],
    texto: v["--text"], muted: v["--muted"], fraco: v["--faint"], lista: v["--texto-lista"], foco: v["--borda-foco"],
    codigo: tom === "grafite" ? "#101115" : v["--codigo-bloco"],
    destaque: c.cheio, "sobre-destaque": c.sobre, "borda-destaque": c.borda, limao: c.texto,
    ambar: v["--amber"], "ambar-borda": `${v["--amber"]}66`, "ambar-fundo": `${v["--amber"]}0d`,
    erro: v["--erro-txt-2"], "erro-fundo": claro ? misturar(v["--panel"], v["--red"], 0.1) : "#3a2229",
  };
}
