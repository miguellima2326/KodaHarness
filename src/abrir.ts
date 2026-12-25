// Abre links e documentos fora do Koda. O Rust confere o que pode e limpa o ambiente do AppImage (specs/021).
import { invoke } from "@tauri-apps/api/core";
import { destinoDoLink } from "./abrir-logic";

export const abrirFora = (alvo: string) => invoke<void>("abrir_fora", { alvo });

function avisar(texto: string) {
  document.querySelector(".copiado.solto")?.remove();
  const el = document.createElement("div");
  el.className = "copiado solto";
  el.textContent = texto;
  document.body.append(el);
  setTimeout(() => el.remove(), 1600);
}

/** `.md` abre no programa padrão. Os outros arquivos poderiam ser executados: só copia o caminho. */
async function abrirArquivo(caminho: string, local: boolean) {
  if (local && /\.md$/i.test(caminho)) {
    try { return await abrirFora(caminho); } catch { /* não existe ou fica fora da pasta pessoal */ }
  }
  await navigator.clipboard.writeText(caminho);
  avisar("Caminho copiado");
}

/** Nenhum link troca a tela do Koda. Vale para o clique normal, com Ctrl e do meio. */
export function ouvirLinks() {
  const clique = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button > 1) return;
    const a = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
    if (!a?.hasAttribute("href")) return;
    const d = destinoDoLink(a.getAttribute("href"), a.closest<HTMLElement>("[data-cwd]")?.dataset.cwd);
    if (d.tipo === "pagina" && e.button === 0) return;
    e.preventDefault();
    if (d.tipo === "fora") abrirFora(d.alvo).catch(() => {});
    if (d.tipo === "arquivo") abrirArquivo(d.caminho, d.local).catch(() => {});
  };
  window.addEventListener("click", clique);
  window.addEventListener("auxclick", clique);
}
