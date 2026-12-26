import { useRef, useState } from "react";
import { Check, Pipette } from "lucide-react";
import { updateSettings, useSettings } from "../settings";
import { APARENCIA_PADRAO, PRONTAS, codigoDa, textoSobre, type CorPronta } from "../tema-logic";
import { Row } from "./Settings";
import { SeletorCor } from "./SeletorCor";

/** Configurações → Aparência (specs/023). */
export function AparenciaPrefs() {
  const { cor } = useSettings().aparencia;
  const [aberto, setAberto] = useState(false);
  const outra = useRef<HTMLButtonElement>(null);
  const propria = !(cor in PRONTAS);
  const guardar = (nova: string) => updateSettings((x) => ({ ...x, aparencia: { ...x.aparencia, cor: nova } }));
  const fechar = () => { setAberto(false); outra.current?.focus(); };
  const bola = (c: string) => ({ background: c, color: textoSobre(c) });
  return (
    <>
      <Row title="Cor de destaque" hint="Vale no app inteiro. Avisos de permissão, erros e Sem travas mantêm as cores deles.">
        <div className="swatches cores-prontas">
          {(Object.keys(PRONTAS) as CorPronta[]).map((k) => (
            <button
              key={k} title={PRONTAS[k].nome} aria-label={PRONTAS[k].nome} aria-pressed={cor === k}
              className={`swatch ${cor === k ? "sel" : ""}`} style={bola(PRONTAS[k].cor)}
              onClick={() => { setAberto(false); guardar(k); }}
            >{cor === k && <Check size={15} strokeWidth={3} />}</button>
          ))}
          <button
            ref={outra} className={`swatch outra ${propria ? "sel" : ""}`} style={propria ? bola(cor) : undefined}
            title={propria ? `Sua cor: ${cor}` : "Outra cor"} aria-label={propria ? `Sua cor: ${cor}. Mudar` : "Outra cor"}
            aria-expanded={aberto} onClick={() => (aberto ? fechar() : setAberto(true))}
          ><Pipette size={14} /></button>
        </div>
      </Row>
      {aberto && <SeletorCor inicial={codigoDa(cor)} onUsar={(c) => { guardar(c); fechar(); }} onCancelar={fechar} />}
      <Row title="Voltar ao padrão" hint="Traz de volta o verde-limão do Koda.">
        <button className="btn sm" disabled={cor === APARENCIA_PADRAO.cor} onClick={() => { setAberto(false); guardar(APARENCIA_PADRAO.cor); }}>Voltar ao padrão</button>
      </Row>
    </>
  );
}
