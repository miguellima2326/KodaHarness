import { useEffect, useSyncExternalStore } from "react";
import { alternar, arranjo, ehAtalhoDaBarra, escFecha, type Arranjo, type Janela } from "./layout-logic";
import { focarCaixa, focoNaJanela } from "./foco";

export const MAC = /Mac/.test(navigator.platform);
const CHAVE = "koda.barra";

let recolhida = localStorage.getItem(CHAVE) === "recolhida";
let gaveta = false;
const ouvintes = new Set<() => void>();
const janela = (): Janela => ({ largura: window.innerWidth, recolhida, gaveta });
// Texto: a tela só redesenha quando o arranjo muda, não a cada pixel.
const foto = () => JSON.stringify(arranjo(janela()));

function mudar(n: Pick<Janela, "recolhida" | "gaveta">) {
  if (n.recolhida !== recolhida) localStorage.setItem(CHAVE, n.recolhida ? "recolhida" : "aberta");
  ({ recolhida, gaveta } = n);
  ouvintes.forEach((f) => f());
}

window.addEventListener("resize", () => {
  if (gaveta && arranjo(janela()).barra === "lado") gaveta = false;
  ouvintes.forEach((f) => f());
});

export function useArranjo(): Arranjo {
  return JSON.parse(useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, foto));
}

export const alternarBarra = () => mudar(alternar(janela()));
export const fecharGaveta = () => { if (gaveta) mudar({ recolhida, gaveta: false }); };
/** Traz a barra para a frente sem mexer na preferência (Ctrl+Shift+P com ela recolhida). */
export const mostrarBarra = () => { if (arranjo(janela()).barra === "fora") mudar({ recolhida, gaveta: true }); };

/** Janela de diálogo, lista ou menu aberto: o teclado é dele. */
const listaAberta = () => !!document.querySelector(".overlay, .sel-menu, .mais-menu, .seletor-cor");

/** Ctrl+B, e Esc na gaveta. */
export function useTeclasDaBarra() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const terminal = !!(e.target as Element).closest?.(".xterm");
      if (ehAtalhoDaBarra(e, { mac: MAC, terminal }) && !document.querySelector(".overlay")) {
        e.preventDefault();
        e.stopPropagation();
        alternarBarra();
      } else if (e.key === "Escape" && escFecha({ lista: listaAberta(), gaveta, cima: false, campo: false, terminal }) === "gaveta") {
        e.preventDefault();
        e.stopPropagation();
        fecharGaveta();
      }
    };
    // Na captura: o Esc que fecha algo não chega à caixa de mensagem, onde interromperia o agente.
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);
}

/** O foco entra na gaveta e volta para a caixa de mensagem. */
export function useFocoDaGaveta(aberta: boolean) {
  useEffect(() => {
    if (!aberta) return;
    focoNaJanela(document.querySelector<HTMLElement>(".sidebar"));
    return () => { setTimeout(focarCaixa); };
  }, [aberta]);
}

/** Esc no que cobre a conversa (alterações, Configurações, Extensões): sai do campo; sem campo, fecha. Um diálogo aberto por cima fecha antes. */
export function useEscPorCima(cima: boolean, fechar: () => void) {
  // No WebKitGTK, cobrir a conversa não tira o foco dela: a pessoa escreveria sem ver.
  useEffect(() => {
    const el = document.activeElement as HTMLElement | null;
    if (cima && el?.closest("[inert]")) el.blur();
  }, [cima]);
  useEffect(() => {
    if (!cima) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const alvo = e.target as HTMLElement;
      const r = escFecha({ lista: listaAberta(), gaveta, cima, campo: !!alvo.closest?.("textarea, input:not([type=checkbox])"), terminal: !!alvo.closest?.(".xterm") });
      if (r !== "campo" && r !== "alteracoes") return;
      e.preventDefault();
      e.stopPropagation();
      if (r === "campo") alvo.blur(); else fechar();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  });
}
