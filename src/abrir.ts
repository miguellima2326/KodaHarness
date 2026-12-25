// Abre links e documentos fora do Koda. O Rust confere o que pode e limpa o ambiente do AppImage (specs/021).
import { invoke } from "@tauri-apps/api/core";

export const abrirFora = (alvo: string) => invoke<void>("abrir_fora", { alvo });

/** Clique em link: abre no navegador em vez de trocar a tela do Koda. */
export function ouvirLinks() {
  window.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
    if (!a?.href || !/^(https?|mailto|tel):/i.test(a.href)) return;
    // Endereço do próprio app (ex.: âncora na página).
    if (a.origin === window.location.origin) return;
    e.preventDefault();
    abrirFora(a.href).catch(() => {});
  });
}
