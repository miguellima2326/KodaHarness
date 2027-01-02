// Navegador integrado: endereço, medidas, mouse e teclado (specs/030). Puro e testado.

/** O que a pessoa digitou vira endereço; o que não parece endereço vira busca. */
export function enderecoDe(texto: string): string | null {
  const t = texto.trim();
  if (!t) return null;
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  // O Bing é o que aceita um navegador sem janela; Google, DuckDuckGo e Brave pedem prova de que não é robô.
  const busca = `https://www.bing.com/search?q=${encodeURIComponent(t)}`;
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

export type Area = { largura: number; altura: number };

/** Tamanho da página: o do painel, ou o de um computador na mesma proporção. */
export function medidas(a: Area, computador: boolean): Area {
  const escala = computador ? Math.max(1280 / a.largura, 1) : 1;
  return { largura: Math.round(a.largura * escala), altura: Math.round(a.altura * escala) };
}

/** Ponto do painel → ponto da página. A imagem encosta no canto de cima e mantém a proporção. */
export function pontoNaPagina(x: number, y: number, painel: Area, pagina: Area): { x: number; y: number } | null {
  const escala = Math.min(painel.largura / pagina.largura, painel.altura / pagina.altura);
  if (!(escala > 0)) return null;
  const px = Math.round(x / escala), py = Math.round(y / escala);
  return px < 0 || py < 0 || px >= pagina.largura || py >= pagina.altura ? null : { x: px, y: py };
}

export type TeclaNav = {
  key: string; code: string; keyCode: number;
  ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean;
  isComposing?: boolean; altGr?: boolean;
};

export const modificadores = (e: Pick<TeclaNav, "ctrlKey" | "altKey" | "shiftKey" | "metaKey">) =>
  (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);

export type AcaoTecla =
  | { tipo: "tecla"; msgs: Record<string, unknown>[] }
  /** O campo escondido recebe o texto pronto: acento, emoji, colar. */
  | { tipo: "campo" }
  | { tipo: "copiar"; recortar: boolean }
  | { tipo: "ir"; acao: "voltar" | "avancar" | "recarregar" }
  | { tipo: "endereco" }
  /** Atalho do Koda: segue para ele. */
  | { tipo: "koda" };

export function tecla(e: TeclaNav): AcaoTecla {
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  const altGr = !!e.altGr || (e.ctrlKey && e.altKey);
  const letra = [...e.key].length === 1;
  if (e.isComposing || e.key === "Dead" || e.key === "Unidentified" || e.key === "Process" || e.keyCode === 229) return { tipo: "campo" };
  if (letra && altGr) return { tipo: "campo" };
  if (ctrl && !e.altKey) {
    if (e.key === "`" || e.key === "'" || e.code === "Backquote" || (e.shiftKey && k === "g") || (!e.shiftKey && k === "b")) return { tipo: "koda" };
    if (!e.shiftKey && k === "v") return { tipo: "campo" };
    if (!e.shiftKey && (k === "c" || k === "x")) return { tipo: "copiar", recortar: k === "x" };
    if (k === "l") return { tipo: "endereco" };
    if (k === "r") return { tipo: "ir", acao: "recarregar" };
  }
  if (e.key === "F5") return { tipo: "ir", acao: "recarregar" };
  if (e.altKey && !ctrl && e.key === "ArrowLeft") return { tipo: "ir", acao: "voltar" };
  if (e.altKey && !ctrl && e.key === "ArrowRight") return { tipo: "ir", acao: "avancar" };
  // ç, ã e outras letras fora do teclado americano entram como texto.
  if (letra && !ctrl && e.key > "~") return { tipo: "campo" };
  const texto = e.key === "Enter" ? "\r" : letra && !ctrl && !e.altKey ? e.key : undefined;
  const base = { type: "input_keyboard", key: e.key, code: e.code, windowsVirtualKeyCode: e.keyCode, modifiers: modificadores(e) };
  return { tipo: "tecla", msgs: [{ ...base, eventType: "keyDown", ...(texto ? { text: texto } : {}) }, { ...base, eventType: "keyUp" }] };
}

/**
 * Texto pronto (acento, emoji, colado) em partes que o motor aceita: o canal de teclas descarta
 * envios de 4 ou mais unidades, e o comando de texto tem limite de tamanho no Windows.
 */
export function partesDoTexto(t: string): { tipo: "letra" | "trecho"; partes: string[] } {
  const letras = [...t.replace(/\r\n?/g, "\n")];
  if (letras.length <= 20) return { tipo: "letra", partes: letras.map((l) => (l === "\n" ? "\r" : l)) };
  const partes: string[] = [];
  for (let i = 0; i < letras.length; i += 8000) partes.push(letras.slice(i, i + 8000).join(""));
  return { tipo: "trecho", partes };
}

/** Um clique abriu uma aba por trás: qual mostrar. */
export function abaNova(antes: string[], agora: { tabId: string; active: boolean }[]): string | null {
  const nova = agora.filter((a) => !antes.includes(a.tabId)).pop();
  return antes.length && nova && !nova.active ? nova.tabId : null;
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

/** Falha do motor em português. */
export function erroDoNavegador(e: unknown): string {
  const t = String(e);
  if (/ERR_NAME_NOT_RESOLVED/.test(t)) return "Não achei esse site. Confira o endereço.";
  if (/ERR_CONNECTION_REFUSED/.test(t)) return "Nada respondeu nesse endereço. O servidor está rodando?";
  if (/ERR_INTERNET_DISCONNECTED|ERR_NETWORK/.test(t)) return "Sem internet.";
  if (/ERR_CERT|ERR_SSL/.test(t)) return "O certificado do site não é confiável.";
  if (/ERR_ABORTED/.test(t)) return "O site interrompeu o carregamento, ou isso é um arquivo para baixar.";
  if (/net::(ERR_\w+)/.test(t)) return `Não consegui abrir a página (${RegExp.$1}).`;
  return t.replace(/^Error: /, "");
}

export const mega = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
