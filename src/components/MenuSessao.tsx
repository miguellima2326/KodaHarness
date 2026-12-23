import { useState } from "react";
import type { Session } from "../types";
import { CORES, type Marca } from "../sessoes-logic";

/** Nome e cor de uma sessão (specs/013, História 5). */
export function MenuSessao({ s, onSalvar, onFechar }: { s: Session; onSalvar: (m: Marca) => void; onFechar: () => void }) {
  const [nome, setNome] = useState(s.title);
  const [cor, setCor] = useState(s.cor);
  const salvar = (n = nome) => { onSalvar({ nome: n, cor }); onFechar(); };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <form className="menu-sessao" onSubmit={(e) => { e.preventDefault(); salvar(); }}
        onKeyDown={(e) => e.key === "Escape" && onFechar()}>
        <label htmlFor="nome-sessao">Nome da sessão</label>
        <input id="nome-sessao" autoFocus value={nome} onFocus={(e) => e.target.select()} onChange={(e) => setNome(e.target.value)} placeholder="Vazio volta ao título automático" />
        <label>Cor</label>
        <div className="swatches">
          <button type="button" title="Sem cor" className={`swatch sem ${!cor ? "sel" : ""}`} onClick={() => setCor(undefined)} />
          {CORES.map((c) => <button type="button" key={c} title={c} className={`swatch ${cor === c ? "sel" : ""}`} style={{ background: c }} onClick={() => setCor(c)} />)}
        </div>
        <div className="menu-sessao-botoes">
          <button type="button" className="btn sm" onClick={() => salvar("")}>Nome automático</button>
          <span className="grow" />
          <button type="button" className="btn sm" onClick={onFechar}>Cancelar</button>
          <button type="submit" className="btn sm primary">Salvar</button>
        </div>
      </form>
    </div>
  );
}
