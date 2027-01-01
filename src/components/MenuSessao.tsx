import { useId, useState } from "react";
import type { Session } from "../types";
import { CORES, type Marca } from "../sessoes-logic";

/** Nome e cor de uma sessão (specs/013, História 5). */
export function MenuSessao({ s, onSalvar, onFechar, naBarra }: { s: Session; /** Dentro da barra lateral, sem janela por cima (specs/025). */ naBarra?: boolean; onSalvar: (m: Marca) => void; onFechar: () => void }) {
  const [nome, setNome] = useState(s.title);
  const [cor, setCor] = useState(s.cor);
  const salvar = (n = nome) => { onSalvar({ nome: n, cor }); onFechar(); };
  const id = useId();
  const form = (
      <form className={`menu-sessao ${naBarra ? "na-barra" : ""}`} onSubmit={(e) => { e.preventDefault(); salvar(); }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onFechar(); } }}>
        <label htmlFor={id}>Nome da sessão</label>
        <input id={id} autoFocus value={nome} onFocus={(e) => e.target.select()} onChange={(e) => setNome(e.target.value)} placeholder="Vazio volta ao título automático" />
        <label>Cor</label>
        <div className="swatches">
          <button type="button" title="Sem cor" className={`swatch sem ${!cor ? "sel" : ""}`} onClick={() => setCor(undefined)} />
          {CORES.map((c) => <button type="button" key={c} title={c} className={`swatch ${cor === c ? "sel" : ""}`} style={{ background: c }} onClick={() => setCor(c)} />)}
        </div>
        <div className="menu-sessao-botoes">
          <button type="button" className="btn sm" title="Volta ao nome automático" onClick={() => salvar("")}>{naBarra ? "Automático" : "Nome automático"}</button>
          <span className="grow" />
          <button type="button" className="btn sm" onClick={onFechar}>Cancelar</button>
          <button type="submit" className="btn sm primary">Salvar</button>
        </div>
      </form>
  );
  return naBarra ? form : <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>{form}</div>;
}
