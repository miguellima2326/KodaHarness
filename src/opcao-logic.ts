// Como aplicar a troca de modelo ou de modo numa sessão com o processo rodando. Puro e testado.

export type ComoAplicar =
  /** O agente troca pelo próprio protocolo, na hora. */
  | "na-hora"
  /** Só vale em processo novo: reinicia antes da próxima mensagem. */
  | "reiniciar";

export function comoAplicar(a: { restartOnOptionChange: boolean; modoAoVivo?: boolean }, chave: "model" | "permissionMode" | "effort", valor: string): ComoAplicar {
  if (!a.restartOnOptionChange) return "na-hora";
  // O Claude só liga o "Sem travas" em processo iniciado assim.
  return a.modoAoVivo && chave === "permissionMode" && valor !== "bypassPermissions" ? "na-hora" : "reiniciar";
}
