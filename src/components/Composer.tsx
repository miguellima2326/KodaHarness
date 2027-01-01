import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Square, Slash, Paperclip, X, FileText, Folder, ClipboardList, Sparkles, Hand } from "lucide-react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import type { Session, SlashCommand } from "../types";
import { adapterOf, modeOptions, modelOptions } from "../engines";
import { cachedCommands } from "../settings";
import { Select } from "./Select";
import { EngineBadge } from "./EngineBadge";
import { historico, navegar, type Posicao } from "../historico-logic";
import { ehColagemGrande, marcadorDe, vazio, type Anexo, type Rascunho } from "../envio-logic";
import { guardarRascunho, lerRascunho, temRascunho } from "../rascunhos";
import { anexoColado, anexoDoCaminho } from "../anexar";
import { sugestaoVisivel } from "../sugestao-logic";
import { useFocoNaCaixa } from "../foco";

export function Composer({
  s, onSend, onAgora, onPuxar, onInterrupt, onOption,
}: {
  s: Session;
  /** Devolve um erro quando a mensagem não pôde ser enviada (o rascunho fica). */
  onSend: (r: Rascunho, agora?: boolean) => string | void;
  /** Manda já o que está na fila, interrompendo o agente (specs/028). */
  onAgora: () => void;
  /** Tira a última da fila e devolve o texto, para editar. */
  onPuxar: () => string | undefined;
  onInterrupt: () => void;
  onOption: (k: "model" | "permissionMode", v: string) => void;
}) {
  const [r, setR] = useState<Rascunho>(() =>
    temRascunho(s.localId) ? lerRascunho(s.localId) : { texto: s.rascunho ?? "", colados: [], anexos: [] });
  // Sempre a versão mais nova: anexos chegam de leituras assíncronas.
  const atual = useRef(r);
  const mudar = (f: (x: Rascunho) => Rascunho) => {
    const n = f(atual.current);
    atual.current = n;
    guardarRascunho(s.localId, n);
    setR(n);
  };
  const text = r.texto;
  const setText = (texto: string) => mudar((x) => ({ ...x, texto }));
  const [erro, setErro] = useState("");
  const [sobre, setSobre] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [hi, setHi] = useState(0);
  // Onde as setas estão no histórico (specs/016).
  const posHist = useRef<Posicao | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useFocoNaCaixa(ta);
  const busy = s.status !== "idle";
  const adapter = adapterOf(s.engine);

  useEffect(() => {
    posHist.current = null;
    const el = ta.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length); // rascunho guardado: continua do fim
    setTimeout(() => resize());
  }, [s.localId]);

  const juntar = (novos: Anexo[]) => mudar((x) => ({ ...x, anexos: [...x.anexos, ...novos.filter((n) => !x.anexos.some((a) => a.caminho && a.caminho === n.caminho))] }));
  const anexarCaminhos = async (caminhos: string[]) => {
    setErro("");
    for (const c of caminhos) {
      try { juntar([await anexoDoCaminho(c)]); } catch (e) { setErro(`Não consegui anexar ${c}: ${e}`); }
    }
    ta.current?.focus();
  };

  // Arrastar arquivos do computador para qualquer parte da janela (specs/013, História 3).
  useEffect(() => {
    let vivo = true;
    let parar: (() => void) | undefined;
    getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (!vivo) return;
      if (payload.type === "enter") setSobre(payload.paths.length > 0);
      else if (payload.type === "leave") setSobre(false);
      else if (payload.type === "drop") { setSobre(false); anexarCaminhos(payload.paths); }
    }).then((f) => { if (vivo) parar = f; else f(); }).catch(() => {});
    return () => { vivo = false; parar?.(); };
  }, [s.localId]); // eslint-disable-line react-hooks/exhaustive-deps

  const escolherArquivos = async () => {
    const x = await open({ multiple: true, title: "Anexar arquivos" }).catch(() => null);
    if (x) anexarCaminhos(Array.isArray(x) ? x : [x]);
  };

  const colar = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imagens = [...e.clipboardData.items].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter((f): f is File => !!f);
    if (imagens.length) {
      e.preventDefault();
      setErro("");
      for (const f of imagens) anexoColado(f).then((a) => juntar([a])).catch((x) => setErro(String(x)));
      return;
    }
    const t = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!ehColagemGrande(t)) return;
    e.preventDefault();
    const el = e.currentTarget;
    const de = el.selectionStart, ate = el.selectionEnd;
    const colado = { n: Math.max(0, ...atual.current.colados.map((c) => c.n)) + 1, texto: t };
    const marca = marcadorDe(colado);
    mudar((x) => ({ ...x, colados: [...x.colados, colado], texto: x.texto.slice(0, de) + marca + x.texto.slice(ate) }));
    setTimeout(() => { el.setSelectionRange(de + marca.length, de + marca.length); resize(); });
  };

  // Editar um texto colado muda o marcador (número de linhas): troca os dois juntos.
  const editarColado = (n: number, texto: string) => mudar((x) => {
    const antigo = x.colados.find((c) => c.n === n)!;
    const novo = { n, texto };
    return { ...x, texto: x.texto.split(marcadorDe(antigo)).join(marcadorDe(novo)), colados: x.colados.map((c) => (c.n === n ? novo : c)) };
  });
  const tirarColado = (n: number) => {
    setEditando(null);
    mudar((x) => {
      const c = x.colados.find((y) => y.n === n)!;
      return { ...x, texto: x.texto.split(marcadorDe(c)).join(""), colados: x.colados.filter((y) => y.n !== n) };
    });
  };

  const all: SlashCommand[] = useMemo(() => {
    const base: SlashCommand[] = s.commands ?? cachedCommands(s.engine) ?? [];
    // /effort é do Koda (tratado no envio): entra no menu mesmo que o Claude não o liste.
    return s.engine === "claude"
      ? [...base.filter((c: SlashCommand) => c.name !== "effort"), { name: "effort", description: "Quanto o Claude raciocina nesta sessão", hint: "low | medium | high | xhigh | max | padrao" }]
      : base;
  }, [s.commands, s.engine]);
  const slash = /^\/(\S*)$/.exec(text);
  const matches = useMemo(() => {
    if (!slash || dismissed) return [];
    const q = slash[1].toLowerCase();
    return all
      .filter((c) => c.name.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, 12);
  }, [slash?.[1], all, dismissed]);

  useEffect(() => setHi(0), [slash?.[1]]);

  const resize = () => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 260) + "px";
  };
  // Outra largura quebra o rascunho em outro número de linhas (specs/022).
  useEffect(() => {
    let largura = ta.current!.offsetWidth;
    const ro = new ResizeObserver(() => {
      const w = ta.current?.offsetWidth ?? 0;
      if (w && w !== largura) { largura = w; resize(); }
    });
    ro.observe(ta.current!);
    return () => ro.disconnect();
  }, []);

  const sugestao = sugestaoVisivel(s, vazio(r));

  const complete = (c: SlashCommand) => {
    setText(`/${c.name} `);
    setTimeout(() => { ta.current?.focus(); resize(); });
  };

  const submit = (agora = false) => {
    const x = atual.current;
    if (vazio(x)) { if (agora && s.fila?.length) onAgora(); return; }
    posHist.current = null;
    const falha = onSend(x, agora);
    if (falha) { setErro(falha); return; }
    setErro("");
    setEditando(null);
    mudar(() => ({ texto: "", colados: [], anexos: [] }));
    setDismissed(false);
    setTimeout(resize);
  };

  return (
    <div className="composer-wrap">
      {sobre && <div className="drop-zone"><div><Paperclip size={22} /> Solte para enviar ao agente</div></div>}
      <div className="composer">
        {matches.length > 0 && (
          <div className="slash-menu">
            <div className="sel-title">Comandos · {adapter.label}</div>
            {matches.map((c, i) => (
              <button key={c.name} className={`slash-opt ${i === hi ? "hi" : ""}`} onMouseEnter={() => setHi(i)} onClick={() => complete(c)}>
                <span className="slash-name">/{c.name}</span>
                {c.hint && <span className="slash-hint">{c.hint}</span>}
                <span className="slash-desc">{c.description}</span>
              </button>
            ))}
          </div>
        )}
        {(r.anexos.length > 0 || r.colados.length > 0) && (
          <div className="anexos">
            {r.anexos.map((a) => (
              <span key={a.id} className="anexo" title={a.caminho ?? a.nome}>
                {a.tipo === "imagem" ? <img src={`data:${a.mime};base64,${a.dados}`} alt="" /> : a.tipo === "pasta" ? <Folder size={13} /> : <FileText size={13} />}
                <span className="anexo-nome">{a.nome}</span>
                <button title="Tirar" onClick={() => mudar((x) => ({ ...x, anexos: x.anexos.filter((y) => y.id !== a.id) }))}><X size={11} /></button>
              </span>
            ))}
            {r.colados.map((c) => (
              <span key={c.n} className={`anexo ${editando === c.n ? "sel" : ""}`}>
                <ClipboardList size={13} />
                <button className="anexo-nome" title="Ver e editar o texto colado" onClick={() => setEditando(editando === c.n ? null : c.n)}>{marcadorDe(c).slice(1, -1)}</button>
                <button title="Tirar" onClick={() => tirarColado(c.n)}><X size={11} /></button>
              </span>
            ))}
          </div>
        )}
        {r.colados.some((c) => c.n === editando) && (
          <textarea className="colado-edit" rows={8} value={r.colados.find((c) => c.n === editando)!.texto}
            onChange={(e) => editarColado(editando!, e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditando(null)} />
        )}
        {erro && <div className="composer-erro">{erro}</div>}
        <textarea
          ref={ta} rows={1} value={text}
          placeholder={sugestao ? `${sugestao}   ⇥ Tab preenche` : busy ? `${adapter.label} está trabalhando… Enter põe na fila, Ctrl+Enter envia agora` : `Mensagem para ${adapter.label} — digite / para comandos`}
          onPaste={colar}
          onChange={(e) => { setText(e.target.value); setDismissed(false); resize(); }}
          onKeyDown={(e) => {
            if (!matches.length && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
              const el = e.currentTarget;
              // ↑ com a caixa vazia traz de volta a última da fila, para editar (specs/028).
              const puxada = e.key === "ArrowUp" && !posHist.current && vazio(atual.current) ? onPuxar() : undefined;
              if (puxada !== undefined) {
                e.preventDefault();
                setText(puxada);
                setDismissed(true);
                setTimeout(() => { el.setSelectionRange(puxada.length, puxada.length); resize(); });
                return;
              }
              const r2 = navegar(historico(s.items, s.fila), posHist.current, { texto: text, inicio: el.selectionStart, fim: el.selectionEnd }, e.key === "ArrowUp" ? "cima" : "baixo");
              if (r2) {
                e.preventDefault();
                posHist.current = r2.pos;
                setText(r2.texto);
                setDismissed(true); // um "/comando" antigo não abre o menu e prende as setas
                setTimeout(() => { el.setSelectionRange(r2.texto.length, r2.texto.length); resize(); });
                return;
              }
            }
            if (matches.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => (h + 1) % matches.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => (h - 1 + matches.length) % matches.length); return; }
              if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && matches[hi] && text !== `/${matches[hi].name}`)) {
                e.preventDefault(); complete(matches[hi]); return;
              }
              if (e.key === "Escape") { e.preventDefault(); setDismissed(true); return; }
            }
            // Tab só preenche a caixa: a pessoa ajusta se quiser e envia com Enter (specs/015).
            if (e.key === "Tab" && !e.shiftKey && sugestao) {
              e.preventDefault();
              const el = e.currentTarget;
              posHist.current = null;
              setText(sugestao);
              setDismissed(true); // sugestão "/comando" não abre o menu
              setTimeout(() => { el.setSelectionRange(sugestao.length, sugestao.length); resize(); });
              return;
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(e.ctrlKey || e.metaKey); }
            if (e.key === "Escape" && busy) onInterrupt();
          }}
        />
        <div className="composer-bar">
          <span className="engine-chip" title={adapter.label}><EngineBadge engine={s.engine} /> <span>{adapter.label}</span></span>
          <Select title="Modelo" icone={Sparkles} value={s.model} options={modelOptions(s)} onChange={(v) => onOption("model", v)} />
          <Select title="Permissões" icone={Hand} value={s.permissionMode} options={modeOptions(s)} onChange={(v) => onOption("permissionMode", v)} />
          <button className="icon-btn" title="Comandos" onClick={() => { setText("/"); setDismissed(false); ta.current?.focus(); }}>
            <Slash size={14} />
          </button>
          <button className="icon-btn" title="Anexar arquivos (ou arraste para a janela)" onClick={escolherArquivos}>
            <Paperclip size={14} />
          </button>
          <span className="grow" />
          {busy && <button className="send stop" title="Interromper (Esc)" onClick={onInterrupt}><Square size={14} /></button>}
          {(!busy || !vazio(r)) && (
            <button className="send" title={busy ? "Pôr na fila (Enter) · Enviar agora (Ctrl+Enter)" : "Enviar (Enter)"} disabled={vazio(r)} onClick={() => submit()}><ArrowUp size={16} /></button>
          )}
        </div>
      </div>
    </div>
  );
}
