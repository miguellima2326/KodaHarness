// Montagem da mensagem: texto colado abreviado, anexos e imagens (specs/013). Puro e testado.

export interface Colado { n: number; texto: string }
export interface Anexo {
  id: string;
  nome: string;
  tipo: "imagem" | "arquivo" | "pasta";
  caminho?: string;
  /** Imagem: tipo e conteúdo em base64. */
  mime?: string;
  dados?: string;
}
export interface Rascunho { texto: string; colados: Colado[]; anexos: Anexo[] }
export interface Imagem { mime: string; dados: string }

export const LIMITE_IMAGEM = 5 * 1024 * 1024;

export const linhas = (t: string) => t.replace(/\n$/, "").split("\n").length;
export const ehColagemGrande = (t: string) => linhas(t) >= 5 || t.length >= 500;

export function marcadorDe(c: Colado) {
  const q = linhas(c.texto);
  return `[Texto colado #${c.n} · ${q === 1 ? `${c.texto.length} caracteres` : `${q} linhas`}]`;
}

/** Troca os marcadores pelo texto colado. Marcador apagado à mão = o texto não vai. */
export function expandir(texto: string, colados: Colado[]) {
  return colados.reduce((t, c) => t.split(marcadorDe(c)).join(c.texto), texto);
}

const MIMES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
export const mimeDeImagem = (nome: string): string | undefined => MIMES[nome.split(".").pop()?.toLowerCase() ?? ""];
export const nomeDoCaminho = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

export const mencao = (caminho: string) => (/\s/.test(caminho) ? `@"${caminho}"` : `@${caminho}`);

export const vazio = (r: Rascunho) => !r.texto.trim() && r.anexos.length === 0;

/**
 * O que aparece na conversa e o que vai para o agente. Imagens vão como imagem quando o
 * agente aceita; arquivos e pastas vão pelo caminho.
 */
export function montarEnvio(r: Rascunho, aceitaImagem: boolean) {
  const mostrado = expandir(r.texto, r.colados).trim();
  const imagens: Imagem[] = [];
  const caminhos: string[] = [];
  for (const a of r.anexos) {
    if (a.tipo === "imagem" && aceitaImagem && a.dados && a.mime) imagens.push({ mime: a.mime, dados: a.dados });
    else if (a.caminho) caminhos.push(mencao(a.caminho));
  }
  const enviado = [mostrado, caminhos.join("\n")].filter(Boolean).join("\n\n");
  return { mostrado, enviado, imagens };
}

/** Mensagem da pessoa longa demais para mostrar inteira na conversa. */
export const ehLonga = (t: string) => linhas(t) > 12 || t.length > 900;
