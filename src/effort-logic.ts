// Comando /effort do Koda: lê o nível pedido e diz o que mostrar. Puro e testado.
// O nível vai para o Claude pelo flag --effort (só vale com processo novo, como o modelo).

export const NIVEIS_EFFORT = ["low", "medium", "high", "xhigh", "max"] as const;
export type NivelEffort = (typeof NIVEIS_EFFORT)[number];

/** `nivel: null` = volta ao padrão do Claude Code (sem --effort). */
export type ComandoEffort = { nivel: NivelEffort | null } | { erro: string };

const USO = `Use /effort ${NIVEIS_EFFORT.join(" | ")} | padrao`;

/** null = a mensagem não é o comando /effort e segue normal para o Claude. */
export function lerComandoEffort(texto: string): ComandoEffort | null {
  const m = /^\/effort(?:\s|$)([\s\S]*)$/i.exec(texto.trim());
  if (!m) return null;
  const partes = m[1].trim().split(/\s+/).filter(Boolean);
  if (partes.length !== 1) return { erro: USO };
  const nivel = partes[0].toLowerCase();
  if (nivel === "padrao" || nivel === "padrão") return { nivel: null };
  if ((NIVEIS_EFFORT as readonly string[]).includes(nivel)) return { nivel: nivel as NivelEffort };
  return { erro: USO };
}

export function mensagemEffort(nivel: NivelEffort | null): string {
  return nivel
    ? `Effort: ${nivel}. Vale a partir da próxima mensagem; o Claude reinicia e retoma a conversa.`
    : "Effort voltou ao padrão do Claude Code. Vale a partir da próxima mensagem.";
}
