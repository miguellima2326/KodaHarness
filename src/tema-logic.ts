// Cores do Koda a partir do que a pessoa escolheu (specs/023). Puro e testado.

export type CorPronta = "limao" | "menta" | "ambar" | "lilas" | "azul" | "turquesa" | "rosa" | "neve";
/** `cor` é o nome de uma cor pronta ou um código `#rrggbb`. */
export type Aparencia = { cor: string };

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

export const APARENCIA_PADRAO: Aparencia = { cor: "limao" };

const ehPronta = (v: unknown): v is CorPronta => Object.keys(PRONTAS).includes(v as string);

/** Aceita `#7fe0b8`, `7FE0B8` e `#7eb`; devolve `#rrggbb` minúsculo, ou null. */
export function lerCodigo(texto: string): string | null {
  const h = texto.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(h)) return `#${h}`;
  return /^[0-9a-f]{3}$/.test(h) ? `#${[...h].map((c) => c + c).join("")}` : null;
}

/** Configuração guardada → aparência válida. `antigo` é o `accent` de antes da 023. */
export function lerAparencia(guardado: unknown, antigo?: unknown): Aparencia {
  const cor = (guardado as { cor?: unknown } | null | undefined)?.cor;
  if (ehPronta(cor)) return { cor };
  if (typeof cor === "string") return { cor: lerCodigo(cor) ?? APARENCIA_PADRAO.cor };
  return { cor: ehPronta(antigo) ? antigo : APARENCIA_PADRAO.cor };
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
/** Fundos do Grafite onde aparece texto na cor de destaque. */
export const FUNDOS = ["#121316", "#17181c", "#1d1e23", "#24252b"];
/** Fundo suave mais forte pintado com o próprio destaque (etiquetas). */
const SUAVE = 0.12;

/** A mesma cor, clareada só o necessário para servir de texto em todos os fundos. */
export function legivel(cor: string) {
  const serve = (c: string) => FUNDOS.every((f) => contraste(c, f) >= TEXTO && contraste(c, misturar(f, c, SUAVE)) >= TEXTO);
  for (let q = 0; q < 1; q += 0.02) {
    const c = misturar(cor, "#ffffff", q);
    if (serve(c)) return c;
  }
  return "#ffffff";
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
  textoClaro: string;
  /** "Deu certo": é o limão da marca só no padrão; com outra cor não segue o destaque. */
  sucesso: string;
  /** Verde-claro dos programas do terminal, pela mesma regra. */
  verdeTerminal: string;
};

export function cores(a: Aparencia): Cores {
  const cheio = codigoDa(a.cor);
  const pronta = ehPronta(a.cor) ? PRONTAS[a.cor] : undefined;
  const sobre = textoSobre(cheio);
  const texto = legivel(cheio);
  const escurecer = sobre === "#ffffff" || luz(cheio) > 0.9;
  const limao = cheio === PRONTAS.limao.cor;
  return {
    cheio, sobre, texto,
    cheioHover: pronta?.clara ?? misturar(cheio, escurecer ? "#000000" : "#ffffff", escurecer ? 0.14 : 0.25),
    borda: FUNDOS.every((f) => contraste(cheio, f) >= MARCA) ? cheio : texto,
    textoClaro: pronta?.clara ?? misturar(texto, "#ffffff", 0.25),
    sucesso: limao ? cheio : "#6fcf97",
    verdeTerminal: limao ? cheio : "#a5dfa0",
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
    "--accent-txt-2": c.textoClaro,
    "--accent-txt-rgb": rgb(c.texto).join(" "),
    "--sucesso": c.sucesso,
    "--sucesso-rgb": rgb(c.sucesso).join(" "),
  };
}
