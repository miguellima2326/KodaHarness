import { useRef, useState, useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Pipette, Sun } from "lucide-react";
import { updateSettings, useSettings } from "../settings";
import { aoMudarCores, modoAtual } from "../tema";
import { APARENCIA_PADRAO, PRONTAS, TONS, codigoDa, textoSobre, tomDe, tonsDo, type Aparencia, type CorPronta, type Tema } from "../tema-logic";
import { Row } from "./Settings";
import { SeletorCor } from "./SeletorCor";

const TEMAS: { id: Tema; nome: string; Icone: typeof Sun }[] = [
  { id: "escuro", nome: "Escuro", Icone: Moon },
  { id: "claro", nome: "Claro", Icone: Sun },
  { id: "sistema", nome: "Igual ao sistema", Icone: Monitor },
];

/** Configurações → Aparência (specs/023). */
export function AparenciaPrefs() {
  const aparencia = useSettings().aparencia;
  const { cor, tema } = aparencia;
  // "Igual ao sistema" pode trocar de modo com esta tela aberta.
  const modo = useSyncExternalStore(aoMudarCores, modoAtual);
  const padrao = (Object.keys(APARENCIA_PADRAO) as (keyof Aparencia)[]).every((k) => aparencia[k] === APARENCIA_PADRAO[k]);
  const [aberto, setAberto] = useState(false);
  const outra = useRef<HTMLButtonElement>(null);
  const propria = !(cor in PRONTAS);
  const mudar = (p: Partial<Aparencia>) => updateSettings((x) => ({ ...x, aparencia: { ...x.aparencia, ...p } }));
  const guardar = (nova: string) => mudar({ cor: nova });
  const fechar = () => { setAberto(false); outra.current?.focus(); };
  const bola = (c: string) => ({ background: c, color: textoSobre(c) });
  return (
    <>
      <Row title="Tema" hint="Igual ao sistema: muda junto quando ele troca entre claro e escuro.">
        <div className="notif-chips" role="group" aria-label="Tema">
          {TEMAS.map(({ id, nome, Icone }) => (
            <button key={id} className={`chip tema-op ${tema === id ? "on" : ""}`} aria-pressed={tema === id} onClick={() => { setAberto(false); mudar({ tema: id }); }}>
              <Icone size={13} /> {nome}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Tom do fundo" hint="O tema claro e o escuro guardam cada um o seu.">
        <div className="notif-chips" role="group" aria-label="Tom do fundo">
          {tonsDo(modo).map((t) => {
            const on = tomDe(aparencia, modo) === t;
            return (
              <button key={t} className={`chip tema-op ${on ? "on" : ""}`} aria-pressed={on}
                onClick={() => { setAberto(false); mudar({ [modo === "claro" ? "tomClaro" : "tomEscuro"]: t }); }}>
                <span className="tom-amostra" style={{ background: TONS[t].fundos[0] }} /> {TONS[t].nome}
              </button>
            );
          })}
        </div>
      </Row>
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
      <Row title="Voltar ao padrão" hint="Traz de volta o escuro, o Grafite e o verde-limão do Koda.">
        <button className="btn sm" disabled={padrao} onClick={() => { setAberto(false); mudar(APARENCIA_PADRAO); }}>Voltar ao padrão</button>
      </Row>
    </>
  );
}
