import { useEffect, type RefObject } from "react";
import { vaiParaACaixa } from "./foco-logic";

const CAMPO = "textarea, input, select, [contenteditable=true], .xterm";
/** Clicar nestes já faz alguma coisa: o foco fica onde o clique deixou. */
const CLICAVEL = `${CAMPO}, button, a, label, summary, [role=button], [role=option], [data-atalho]`;

/** Uma janela ou lista aberta por cima fica com o teclado. */
const livre = (caixa: HTMLElement | null) =>
  !!caixa && caixa.offsetParent !== null && !caixa.closest("[inert]") && !document.querySelector(".overlay, .sel-menu, .mais-menu");
const emCampo = () => !!document.activeElement?.closest(CAMPO);

/** Devolve o teclado à caixa de mensagem depois de fechar o que estava por cima dela. */
export const focarCaixa = () => {
  const caixa = document.querySelector<HTMLTextAreaElement>(".composer textarea:not(.colado-edit)");
  if (livre(caixa) && !emCampo()) caixa!.focus({ preventScroll: true });
};

/** Com a conversa na tela, dá para escrever sem clicar na caixa de mensagem. */
export function useFocoNaCaixa(ref: RefObject<HTMLTextAreaElement | null>) {
  useEffect(() => {
    const focar = () => {
      if (livre(ref.current) && !emCampo() && !window.getSelection()?.toString()) ref.current!.focus({ preventScroll: true });
    };
    // O navegador entrega a tecla a quem estiver com o foco depois do keydown: nada se perde.
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !livre(ref.current)) return;
      const altGr = e.getModifierState("AltGraph") || (e.ctrlKey && e.altKey);
      const t = { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, altGr };
      if (vaiParaACaixa(t, { campo: emCampo(), cartao: !!document.querySelector(".messages [data-atalho]") })) ref.current!.focus({ preventScroll: true });
    };
    const clique = (e: MouseEvent) => {
      if (e.button === 0 && !(e.target as Element).closest?.(CLICAVEL)) setTimeout(focar); // depois que o clique abrir o que tiver de abrir
    };
    window.addEventListener("focus", focar);
    window.addEventListener("keydown", tecla);
    window.addEventListener("click", clique);
    return () => {
      window.removeEventListener("focus", focar);
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("click", clique);
    };
  }, [ref]);
}

/** `ref` das janelas por cima da conversa: tira o teclado da caixa de mensagem que ficou atrás. */
export const focoNaJanela = (el: HTMLElement | null) => {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
};
