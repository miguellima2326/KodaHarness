import { PanelLeft } from "lucide-react";
import { useAtualizacao } from "../atualizacao";
import { mostrarAviso } from "../atualizacao-logic";
import { rotuloDaBarra } from "../layout-logic";
import { alternarBarra, MAC } from "../layout";

/** Traz a barra lateral de volta e mostra o que ela mostraria: sessões esperando e versão nova (specs/022). */
export function BotaoBarra({ esperando }: { esperando: number }) {
  const atualizacao = mostrarAviso(useAtualizacao());
  const rotulo = rotuloDaBarra(esperando, atualizacao, MAC);
  return (
    <button className="icon-btn botao-barra" title={rotulo} aria-label={rotulo} onClick={alternarBarra}>
      <PanelLeft size={16} />
      {esperando > 0 ? <span className="botao-barra-num">{esperando}</span> : atualizacao && <span className="botao-barra-ponto" />}
    </button>
  );
}
