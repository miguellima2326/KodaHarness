// Transforma arquivos arrastados, escolhidos ou colados em anexos (specs/013).
import { invoke } from "@tauri-apps/api/core";
import { LIMITE_IMAGEM, mimeDeImagem, nomeDoCaminho, type Anexo } from "./envio-logic";

export async function anexoDoCaminho(caminho: string): Promise<Anexo> {
  const nome = nomeDoCaminho(caminho);
  const mime = mimeDeImagem(nome);
  const info = await invoke<{ pasta: boolean; tamanho: number; dados: string | null }>("ler_anexo", { caminho, conteudo: !!mime });
  const id = crypto.randomUUID();
  if (info.pasta) return { id, nome, caminho, tipo: "pasta" };
  // Imagem grande demais vai só pelo caminho.
  if (mime && info.dados) return { id, nome, caminho, tipo: "imagem", mime, dados: info.dados };
  return { id, nome, caminho, tipo: "arquivo" };
}

export function anexoColado(f: File): Promise<Anexo> {
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(f.type)) return Promise.reject("Esse formato de imagem não é aceito (use PNG, JPG, GIF ou WebP).");
  if (f.size > LIMITE_IMAGEM) return Promise.reject("Imagem grande demais (máximo 5 MB).");
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onerror = () => erro("Não consegui ler a imagem colada.");
    r.onload = () => ok({ id: crypto.randomUUID(), nome: f.name || `print.${f.type.split("/")[1]}`, tipo: "imagem", mime: f.type, dados: String(r.result).split(",")[1] ?? "" });
    r.readAsDataURL(f);
  });
}

/** Miniatura pequena para guardar na conversa. */
export function miniatura(mime: string, dados: string): Promise<string | undefined> {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const f = Math.min(1, 220 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * f));
      c.height = Math.max(1, Math.round(img.height * f));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL("image/png"));
    };
    img.onerror = () => ok(undefined);
    img.src = `data:${mime};base64,${dados}`;
  });
}
