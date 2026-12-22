import { useEffect, useState } from "react";
import { Server, Plus, Trash2, PlugZap, CheckCircle2, XCircle, ShieldAlert, ShieldCheck, Loader2 } from "lucide-react";
import { useSettings } from "../settings";
import { chavesDoHost, confiarChaves, removerMaquina, salvarMaquina, testarMaquina, type ChavesDoHost, type Maquina, type ResultadoTeste } from "../remote";
import { validarAlvo } from "../remote-logic";

const AGENTES: { bin: string; label: string }[] = [
  { bin: "claude", label: "Claude" },
  { bin: "opencode", label: "OpenCode" },
  { bin: "codex-acp", label: "Codex" },
  { bin: "agy", label: "Antigravity" },
  { bin: "git", label: "git" },
  { bin: "gh", label: "GitHub CLI" },
];

/** Configurações → Máquinas (specs/002, História 1). */
export function MachinesSection() {
  const s = useSettings();
  const lista = s.machines ?? [];
  const [novo, setNovo] = useState(false);
  const [recemCriada, setRecemCriada] = useState<string | null>(null);

  return (
    <>
      <h2>Máquinas</h2>
      <p className="muted">
        Rode agentes em outro computador da sua rede (ou da sua VPN) por SSH. O Koda usa a sua chave SSH e o seu{" "}
        <code>~/.ssh/config</code>; nunca pede nem guarda senha. A máquina precisa ser Linux e ter os agentes instalados e logados lá.
      </p>
      {lista.map((m) => <MachineCard key={m.id} m={m} testarJa={m.id === recemCriada} />)}
      {novo
        ? <MachineCard m={{ id: crypto.randomUUID(), name: "", target: "" }} novo onDone={(id) => { setNovo(false); if (id) setRecemCriada(id); }} />
        : <button className="btn" onClick={() => setNovo(true)}><Plus size={14} /> Adicionar máquina</button>}
    </>
  );
}

function MachineCard({ m, novo, testarJa, onDone }: { m: Maquina; novo?: boolean; testarJa?: boolean; onDone?: (criada?: string) => void }) {
  const [name, setName] = useState(m.name);
  const [target, setTarget] = useState(m.target);
  const [editando, setEditando] = useState(!!novo);
  const [testando, setTestando] = useState(false);
  const [res, setRes] = useState<ResultadoTeste | null>(null);
  const [chaves, setChaves] = useState<ChavesDoHost | null>(null);
  const [erroChaves, setErroChaves] = useState("");
  const [apagar, setApagar] = useState(false);

  const erroAlvo = editando && target ? validarAlvo(target) : null;
  const podeSalvar = name.trim() && target.trim() && !validarAlvo(target);

  const testar = async (alvo = m) => {
    setTestando(true);
    setRes(null);
    setChaves(null);
    setErroChaves("");
    const r = await testarMaquina(alvo);
    setRes(r);
    if (r.tipo === "chave-desconhecida") {
      // FR-004: mostrar a impressão digital antes de confiar.
      await chavesDoHost(alvo.target).then(setChaves).catch((e) => setErroChaves(String(e)));
    }
    setTestando(false);
  };

  const salvarETestar = async () => {
    if (!podeSalvar) return;
    const nova: Maquina = { ...m, name: name.trim(), target: target.trim() };
    salvarMaquina(nova);
    setEditando(false);
    // Máquina nova: o cartão da lista (que fica) é quem testa; este some.
    if (novo) return onDone?.(nova.id);
    await testar(nova);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (testarJa) testar(); }, [testarJa]);

  const confiar = async () => {
    if (!chaves) return;
    try {
      await confiarChaves(chaves.lines);
      await testar({ ...m, name, target });
    } catch (e) {
      setErroChaves(String(e));
    }
  };

  const bins = res?.tipo === "ok" ? res.bins : m.bins;

  return (
    <div className="eng-card">
      <div className="eng-head">
        <span className="mach-ico"><Server size={17} /></span>
        <div className="eng-title">
          <div className="eng-name">{m.name || "Nova máquina"}</div>
          <div className="eng-blurb"><code>{m.target || "usuário@endereço"}</code>{m.os ? ` · ${m.os}` : ""}</div>
        </div>
        {!editando && (
          <>
            <button className="btn sm" onClick={() => testar()} disabled={testando}>
              {testando ? <Loader2 size={13} className="spin" /> : <PlugZap size={13} />} Testar
            </button>
            <button className="btn sm" onClick={() => setEditando(true)}>Editar</button>
          </>
        )}
      </div>

      <div className="eng-body">
        {editando && (
          <>
            <div className="set-grid">
              <label className="set-field">
                <span>Nome</span>
                <input value={name} placeholder="PC 3060" onChange={(e) => setName(e.target.value)} autoFocus spellCheck={false} />
              </label>
              <label className="set-field">
                <span>Endereço SSH</span>
                <input value={target} placeholder="usuario@192.168.1.3 ou apelido" onChange={(e) => setTarget(e.target.value)} spellCheck={false} />
              </label>
            </div>
            {erroAlvo && <div className="eng-status bad"><XCircle size={13} /> {erroAlvo}</div>}
            <div className="set-note">O mesmo que você digitaria em <code>ssh …</code>. Se o IP muda, use um apelido do <code>~/.ssh/config</code> ou o endereço da VPN.</div>
            <div className="wt-actions">
              {!novo && (apagar
                ? <button className="btn sm danger" onClick={() => removerMaquina(m.id)}><Trash2 size={13} /> Confirmar remoção</button>
                : <button className="btn sm danger" onClick={() => setApagar(true)} title="As sessões antigas continuam como histórico"><Trash2 size={13} /> Remover</button>)}
              <span className="grow" />
              <button className="btn sm" onClick={() => { setEditando(false); setName(m.name); setTarget(m.target); onDone?.(); }}>Cancelar</button>
              <button className="btn sm primary" disabled={!podeSalvar} onClick={salvarETestar}>Salvar e testar</button>
            </div>
          </>
        )}

        {testando && <div className="eng-status"><Loader2 size={13} className="spin" /> Conectando…</div>}
        {res?.tipo === "ok" && <div className="eng-status ok"><CheckCircle2 size={13} /> Conectado · {res.os}</div>}
        {res && res.tipo !== "ok" && res.tipo !== "chave-desconhecida" && (
          <div className={`eng-status bad`}>{res.tipo === "chave-mudou" ? <ShieldAlert size={13} /> : <XCircle size={13} />} {res.mensagem.replace(/<endereço>/g, target)}</div>
        )}
        {res?.tipo === "chave-desconhecida" && (
          <div className="mach-keys">
            <div className="eng-status"><ShieldCheck size={13} /> {res.mensagem}</div>
            {chaves && (
              <>
                <p>Identidade apresentada por <code>{chaves.host}</code>:</p>
                <ul>{chaves.fingerprints.map((f) => <li key={f}><code>{f}</code></li>)}</ul>
                <p className="set-note">Na própria máquina, <code>ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub</code> mostra a impressão digital para comparar.</p>
                <div className="wt-actions">
                  <button className="btn sm" onClick={() => { setRes(null); setChaves(null); }}>Não confiar</button>
                  <button className="btn sm primary" onClick={confiar}>Confiar nesta máquina</button>
                </div>
              </>
            )}
            {erroChaves && <div className="eng-status bad"><XCircle size={13} /> {erroChaves}</div>}
          </div>
        )}

        {bins && !editando && (
          <div className="mach-bins">
            {AGENTES.map((a) => (
              <span key={a.bin} className={`mach-bin ${bins[a.bin] ? "ok" : ""}`} title={bins[a.bin] || "não encontrado"}>
                {bins[a.bin] ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {a.label}
              </span>
            ))}
          </div>
        )}
        {!bins && !editando && !res && !testando && <div className="set-note">Ainda não testada.</div>}
      </div>
    </div>
  );
}
