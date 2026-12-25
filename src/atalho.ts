import { useEffect, useRef } from "react";
import { teclaDoCartao, type Onde } from "./atalho-logic";

function ondeFoi(alvo: HTMLElement | null): Onde {
  const campo = alvo?.closest?.("textarea, input:not([type=checkbox]):not([type=radio]), [contenteditable=true], .xterm");
  if (!campo) return "livre";
  return campo.matches(".composer textarea:not(.colado-edit)") && !(campo as HTMLTextAreaElement).value ? "caixa-vazia" : "digitando";
}

/**
 * Teclado para o primeiro cartão em aberto da conversa. `agir` devolve true se usou a tecla.
 * Devolve a ref que vai no elemento do cartão (junto de `data-atalho`).
 */
export function useAtalhoDoCartao(ativo: boolean, agir: (t: number | "enter", noCartao: boolean) => boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const nasceu = useRef(Date.now());
  useEffect(() => {
    if (!ativo) return;
    const k = (e: KeyboardEvent) => {
      const el = ref.current;
      if (!el || el.closest("[inert]") || document.querySelector(".overlay")) return;
      if (document.querySelector(".messages [data-atalho]") !== el) return;
      const alvo = e.target as HTMLElement | null;
      const t = teclaDoCartao(e, ondeFoi(alvo), Date.now() - nasceu.current);
      // Enter num botão já é o clique dele.
      if (t === null || (t === "enter" && alvo?.closest?.("button"))) return;
      if (agir(t, el.contains(alvo))) e.preventDefault();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  return ref;
}
