// O que fazer com um link clicado no Koda (specs/021). Puro e testado.
import { defaultUrlTransform } from "react-markdown";

export type Destino =
  /** Parte da própria página (nota de rodapé). */
  | { tipo: "pagina" }
  | { tipo: "fora"; alvo: string }
  /** `local`: existe neste computador. */
  | { tipo: "arquivo"; caminho: string; local: boolean }
  | { tipo: "nada" };

const ABSOLUTO = /^(\/|[a-z]:[\\/])/i;

/** `href`: como está no link. `cwd`: pasta da sessão, ou `ssh://máquina/pasta`. */
export function destinoDoLink(href: string | null | undefined, cwd = ""): Destino {
  const h = (href ?? "").trim();
  if (h.startsWith("#")) return { tipo: "pagina" };
  if (/^(https?:\/\/|mailto:|tel:)/i.test(h)) return { tipo: "fora", alvo: h };
  let c = h.replace(/^file:\/\/(localhost)?(?=\/)/i, "").replace(/^\/(?=[a-z]:[\\/])/i, "");
  // Sobrou outro protocolo (javascript:, data:…)? "x.ts:12" não é um.
  if (/^[a-z][a-z0-9+.-]*:(?!\d+(:\d+)?$)/i.test(c) && !ABSOLUTO.test(c)) return { tipo: "nada" };
  c = c.replace(/[#?].*$/, "").replace(/(:\d+){1,2}$/, "");
  try { c = decodeURIComponent(c); } catch { /* "%" solto no nome */ }
  if (!c) return { tipo: "nada" };
  const remoto = /^ssh:\/\/[^/]+(\/.*)$/.exec(cwd);
  const pasta = (remoto ? remoto[1] : cwd).replace(/[\\/]+$/, "");
  const caminho = ABSOLUTO.test(c) || !pasta ? c : `${pasta}/${c.replace(/^\.\//, "")}`;
  return { tipo: "arquivo", caminho, local: !remoto && ABSOLUTO.test(caminho) };
}

/** O padrão do markdown apaga endereço de arquivo (`file://`, `C:\`, `x.ts:12`); o clique precisa dele. */
export const enderecoNoMarkdown = (url: string) =>
  destinoDoLink(url).tipo === "arquivo" ? url : defaultUrlTransform(url);
