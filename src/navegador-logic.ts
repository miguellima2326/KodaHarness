// Navegador integrado: endereço, lugar da página e acesso dos agentes (specs/032). Puro e testado.

/** O que a pessoa digitou vira endereço; o que não parece endereço vira busca. */
export function enderecoDe(texto: string): string | null {
  const t = texto.trim();
  if (!t) return null;
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  const busca = `https://www.google.com/search?q=${encodeURIComponent(t)}`;
  if (/\s/.test(t) || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t)) return busca;
  const host = t.split(/[/?#]/)[0];
  const nome = host.replace(/:\d+$/, "");
  // Servidor de desenvolvimento quase nunca tem https.
  if (/^(localhost|\[[0-9a-f:]+\]|\d{1,3}(\.\d{1,3}){3}|[^.]+\.(localhost|local|test))$/i.test(nome)) return `http://${t}`;
  if (/^[^\s.]+(\.[^\s.]+)+$/.test(nome) || (nome !== host && nome)) return `${nome === host || nome.includes(".") ? "https" : "http"}://${t}`;
  return busca;
}

/** Endereço sem o que só atrapalha a leitura. */
export const enderecoCurto = (url: string) => (url === "about:blank" ? "" : url.replace(/^https?:\/\/([^/]+)\/$/, (u) => u.slice(0, -1)));

/** Onde a página fica na janela, e o zoom dela. */
export type Lugar = { x: number; y: number; largura: number; altura: number; zoom: number };
type Caixa = { left: number; top: number; width: number; height: number };

/** `computador`: mostra a página como numa tela de 1280 de largura, menor. Painel fechado ou dobrado não tem lugar. */
export function lugarDe(c: Caixa, computador: boolean): Lugar | null {
  if (c.width < 50 || c.height < 50) return null;
  return {
    x: Math.round(c.left), y: Math.round(c.top), largura: Math.round(c.width), altura: Math.round(c.height),
    zoom: computador ? Math.min(Math.round((c.width / 1280) * 100) / 100, 1) : 1,
  };
}
export const mesmoLugar = (a: Lugar | null, b: Lugar | null) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Pontos onde conferir se algo do Koda abriu por cima: a página do sistema fica sempre na frente, e um
 * menu por baixo dela não seria visto. A cada 90 px: nenhum menu do Koda é menor que isso.
 */
export function pontosDe(l: Lugar, passo = 90): { x: number; y: number }[] {
  const em = (inicio: number, tam: number) => {
    const n = Math.max(2, Math.ceil((tam - 8) / passo) + 1);
    return Array.from({ length: n }, (_, i) => inicio + 4 + ((tam - 8) * i) / (n - 1));
  };
  return em(l.y, l.altura).flatMap((y) => em(l.x, l.largura).map((x) => ({ x, y })));
}

/* ---------- o agente no navegador (specs/031) ---------- */

/** Pedido do próprio Koda, e não do agente: a resposta não vai para o protocolo dele. */
const PREFIXO = "koda-nav:";
export const USAR_SITE = "Usar um site";
export const idDoPedido = (id: string) => PREFIXO + id;
export const pedidoDoNavegador = (requestId: string): string | null => (requestId.startsWith(PREFIXO) ? requestId.slice(PREFIXO.length) : null);

/** Opções do `claude` para esta conversa. O segredo vai por variável: a linha de comando é visível a outros usuários. */
export const VARIAVEL = "KODA_NAVEGADOR";
export function argsClaude(url: string): string[] {
  const servidor = { type: "http", url, headers: { Authorization: `Bearer \${${VARIAVEL}}` } };
  // Quem pede permissão é o Koda, por site: o Claude não pergunta de novo a cada clique.
  return ["--mcp-config", JSON.stringify({ mcpServers: { koda: servidor } }), "--allowedTools", "mcp__koda"];
}
export const servidorAcp = (url: string, segredo: string) => ({ type: "http", name: "koda", url, headers: [{ name: "Authorization", value: `Bearer ${segredo}` }] });

export const erroDoNavegador = (e: unknown) => String(e).replace(/^Error: /, "");
