// O motivo real de um erro ACP: "Internal error" sozinho não ajuda ninguém. Puro e testado.

export function motivoDoErro(e: any): string {
  let detalhe: unknown = e?.data?.message ?? e?.data?.details;
  // Às vezes vem o JSON cru da API dentro do texto.
  if (typeof detalhe === "string") {
    try { detalhe = JSON.parse(detalhe)?.error?.message ?? detalhe; } catch { /* já é texto */ }
  }
  const texto = typeof detalhe === "string" && detalhe ? detalhe : e?.message ?? JSON.stringify(e);
  return /model is not supported when using Codex/i.test(texto)
    ? `${texto}\nEscolha outro modelo ou atualize o adaptador em Configurações > Agentes.`
    : texto;
}
