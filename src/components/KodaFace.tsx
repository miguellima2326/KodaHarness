import { memo } from "react";

/** Rosto do Koda (desenhos e animações de koda-face.js). */
export type KodaEstado = "parado" | "pensando" | "escrevendo" | "pronto" | "erro" | "dormindo";

const ESTADOS: Record<KodaEstado, [string, string]> = {
  "parado": [
    "Parado",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#B6F23C\"></rect><g class=\"k-a k-pisca\"><path d=\"M156 200v72M356 200v72\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g><path d=\"M216 344h80\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path>"
  ],
  "pensando": [
    "Pensando",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#B6F23C\"></rect><g class=\"k-a k-olha\"><circle cx=\"152\" cy=\"232\" r=\"46\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"40\"></circle><circle cx=\"360\" cy=\"232\" r=\"46\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"40\"></circle></g><path class=\"k-a k-cursor\" d=\"M216 352h80\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path>"
  ],
  "escrevendo": [
    "Escrevendo",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#B6F23C\"></rect><path d=\"M156 188v60M356 188v60\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle class=\"k-a k-d1\" cx=\"184\" cy=\"344\" r=\"25\" fill=\"#17181C\"></circle><circle class=\"k-a k-d2\" cx=\"256\" cy=\"344\" r=\"25\" fill=\"#17181C\"></circle><circle class=\"k-a k-d3\" cx=\"328\" cy=\"344\" r=\"25\" fill=\"#17181C\"></circle>"
  ],
  "pronto": [
    "Pronto",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#B6F23C\"></rect><g class=\"k-a k-pula\"><path d=\"M92 256l58-62 58 62M304 256l58-62 58 62\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M212 330q44 44 88 0\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g>"
  ],
  "erro": [
    "Erro",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#FF5C6C\"></rect><g class=\"k-a k-treme\"><path d=\"M104 172l76 68-76 68M408 172l-76 68 76 68M216 344h80\" fill=\"none\" stroke=\"#17181C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g>"
  ],
  "dormindo": [
    "Sem conexão",
    "<rect width=\"512\" height=\"512\" rx=\"116\" fill=\"#17181C\"></rect><g class=\"k-a k-respira\"><path d=\"M108 248h80M324 248h80M232 336h48\" fill=\"none\" stroke=\"#B6F23C\" stroke-width=\"48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g>"
  ]
};

export const KodaFace = memo(function KodaFace({ estado = "parado", size = 24, title }: { estado?: KodaEstado; size?: number; title?: string }) {
  const [nome, desenho] = ESTADOS[estado] ?? ESTADOS.parado;
  return (
    <svg
      className="koda-face" viewBox="0 0 512 512" width={size} height={size} role="img"
      aria-label={`Koda: ${nome}`} dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : "") + desenho }}
    />
  );
});

export const KODA_LABEL: Record<KodaEstado, string> = {
  parado: "Parado", pensando: "Pensando", escrevendo: "Escrevendo", pronto: "Pronto", erro: "Erro", dormindo: "Sem conexão",
};
