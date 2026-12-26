import { useEffect, useRef, useState } from "react";
import { cores, deHsv, lerCodigo, paraHsv, type Hsv } from "../tema-logic";
import { fimDaPrevia, modoAtual, previa, tomAtual } from "../tema";
import { KodaFace } from "./KodaFace";

const EIXOS: { id: keyof Hsv; nome: string; max: number; unidade: string }[] = [
  { id: "h", nome: "Cor", max: 359, unidade: "°" },
  { id: "s", nome: "Intensidade", max: 100, unidade: "%" },
  { id: "v", nome: "Brilho", max: 100, unidade: "%" },
];

/** Cada trilha mostra o que muda ao arrastar. */
function trilha(id: keyof Hsv, c: Hsv) {
  const pontos = id === "h" ? [0, 60, 120, 180, 240, 300, 359].map((h) => deHsv({ h, s: 100, v: 100 }))
    : [0, 100].map((x) => deHsv({ ...c, [id]: x }));
  return `linear-gradient(to right, ${pontos.join(", ")})`;
}

/** Cor livre, com prévia no app inteiro (specs/023, História 2). Só vale ao clicar em "Usar esta cor". */
export function SeletorCor({ inicial, onUsar, onCancelar }: { inicial: string; onUsar: (cor: string) => void; onCancelar: () => void }) {
  const [cor, setCor] = useState(inicial);
  const [hsv, setHsv] = useState(() => paraHsv(inicial));
  const [codigo, setCodigo] = useState(inicial);
  const caixa = useRef<HTMLDivElement>(null);
  const invalido = !lerCodigo(codigo);
  const modo = modoAtual();
  const c = cores({ cor }, tomAtual());

  useEffect(() => { previa(cor); }, [cor]);
  // Sair da tela sem confirmar também devolve a cor anterior.
  useEffect(() => { caixa.current?.querySelector("input")?.focus(); return fimDaPrevia; }, []);

  const arrastar = (id: keyof Hsv, v: number) => {
    const novo = { ...hsv, [id]: v };
    // Quase cinza ou preto, o tom não aparece: arrastar "Cor" já traz intensidade e brilho.
    if (id === "h" && novo.s < 4) novo.s = 60;
    if (id === "h" && novo.v < 4) novo.v = 90;
    setHsv(novo);
    setCor(deHsv(novo));
    setCodigo(deHsv(novo));
  };
  const digitar = (t: string) => {
    setCodigo(t);
    const lido = lerCodigo(t);
    if (lido) { setCor(lido); setHsv(paraHsv(lido)); }
  };

  return (
    <div
      className="seletor-cor" ref={caixa} role="group" aria-label="Outra cor"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancelar(); } }}
    >
      {EIXOS.map((x) => (
        <label key={x.id} className="cor-eixo">
          <span>{x.nome}</span>
          <input
            type="range" min={0} max={x.max} value={hsv[x.id]} aria-valuetext={`${hsv[x.id]}${x.unidade}`}
            style={{ background: trilha(x.id, hsv) }} onChange={(e) => arrastar(x.id, Number(e.target.value))}
          />
        </label>
      ))}
      <div className="cor-eixo">
        <label htmlFor="cor-codigo">Código</label>
        <input
          id="cor-codigo" className="cor-codigo" value={codigo} spellCheck={false} maxLength={9}
          aria-invalid={invalido} aria-describedby="cor-recado" onChange={(e) => digitar(e.target.value)}
          // Sem o preventDefault, o mesmo Enter aciona o botão que recebe o foco e reabre o seletor.
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!invalido) onUsar(cor); } }}
        />
        <span className="cor-exemplo" aria-hidden="true">
          <KodaFace size={26} />
          <span className="btn sm primary">Botão</span>
          <span className="cor-exemplo-txt">texto</span>
        </span>
      </div>
      <p id="cor-recado" className={`cor-recado ${invalido ? "ruim" : ""}`} role="status">
        {invalido ? "Código inválido. Use 6 números ou letras de A a F, como #7fe0b8."
          : c.texto !== c.cheio ? `Para dar boa leitura, textos e bordas usam um tom mais ${modo === "claro" ? "escuro" : "claro"} desta cor.` : ""}
      </p>
      <div className="cor-botoes">
        <button className="btn sm primary" disabled={invalido} onClick={() => onUsar(cor)}>Usar esta cor</button>
        <button className="btn sm" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
