// Onde abrir a lista de um seletor, sem sair da janela. Puro e testado.
type Botao = { left: number; right: number; top: number; bottom: number; width: number };
type Tamanho = { largura: number; altura: number };

const MARGEM = 8;

export function posicaoDaLista(b: Botao, lista: Tamanho, janela: Tamanho, prefereBaixo: boolean, mesmaLargura: boolean) {
  const acima = b.top - MARGEM * 2;
  const abaixo = janela.altura - b.bottom - MARGEM * 2;
  const quer = Math.min(lista.altura, 380);
  // Fica do lado preferido se couber; senão, no lado com mais espaço.
  const baixo = prefereBaixo ? abaixo >= quer || abaixo >= acima : !(acima >= quer || acima >= abaixo);
  const largura = mesmaLargura ? b.width : lista.largura;
  const esquerda = b.left + largura > janela.largura - MARGEM ? b.right - largura : b.left;
  return {
    left: Math.max(MARGEM, esquerda),
    top: baixo ? b.bottom + 6 : ("auto" as const),
    bottom: baixo ? ("auto" as const) : janela.altura - b.top + 6,
    maxHeight: Math.max(120, Math.min(380, baixo ? abaixo : acima)),
    ...(mesmaLargura ? { width: b.width, minWidth: b.width } : {}),
  };
}
