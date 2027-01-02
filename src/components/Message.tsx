import { pedidoDoNavegador } from "../navegador-logic";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useAtalhoDoCartao } from "../atalho";
import { opcoesDoPedido } from "../atalho-logic";
import { comOutro, ehPerguntaComOpcoes, escolher, faltam, lerPerguntas, montarRespostas, respondeNoClique, type Escolha } from "../pergunta-logic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ChevronRight, Terminal, FileText, FilePen, Search, Globe, Bot, Wrench, Brain,
  ShieldAlert, Layers, Check, X, CheckCheck, AlertTriangle, Info, ListTodo, MessageCircleQuestion, Folder,
} from "lucide-react";
import type { FilePatch, Item } from "../types";
import { ehLonga } from "../envio-logic";
import { enderecoNoMarkdown } from "../abrir-logic";
import { acaoAtual, resumoDasAcoes } from "../acoes-logic";
import { makePatch } from "../engines/base";
import { CodeBlock, DiffView, OutputView, patchStats } from "./Code";
import { highlightBlock, langFromPath } from "../highlight";

export const Markdown = memo(({ text }: { text: string }) => (
  <div className="md">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      urlTransform={enderecoNoMarkdown}
      components={{
        pre: ({ children }) => <>{children}</>,
        code: ({ className, children }) => {
          const m = /language-([\w+#.-]+)/.exec(className ?? "");
          const code = String(children ?? "");
          if (!m && !code.includes("\n")) return <code>{children}</code>;
          return <CodeBlock code={code} lang={m?.[1]} />;
        },
      }}
    >
      {text}
    </ReactMarkdown>
  </div>
));

function shortPath(p?: string) {
  if (!p) return "";
  const parts = p.split(/[\\/]/);
  return parts.length > 3 ? "…/" + parts.slice(-3).join("/") : p;
}

const EDIT_TOOLS = ["Edit", "Write", "MultiEdit", "write", "edit", "write_file", "replace_file_content", "create_file"];

function toolIcon(name: string) {
  const n = name.toLowerCase();
  if (n === "bash" || n === "monitor" || n.includes("shell") || n.includes("command")) return Terminal;
  if (n === "read" || n.includes("view_file") || n.includes("read_file")) return FileText;
  if (EDIT_TOOLS.includes(name) || n.includes("edit") || n.includes("write")) return FilePen;
  if (n === "grep" || n === "glob" || n.includes("search") || n.includes("find")) return Search;
  if (n.startsWith("web")) return Globe;
  if (n === "task" || n === "agent") return Bot;
  if (n.includes("todo")) return ListTodo;
  return Wrench;
}

export function toolSummary(_name: string, input: any): string {
  if (!input) return "";
  if (input.command) return input.command;
  if (input.file_path) return shortPath(input.file_path);
  const anyPath = input.path ?? input.Path ?? input.filePath ?? input.TargetFile ?? input.AbsolutePath;
  if (typeof anyPath === "string" && !input.pattern) return shortPath(anyPath);
  if (input.CommandLine) return input.CommandLine;
  if (input.notebook_path) return shortPath(input.notebook_path);
  if (input.pattern) return input.pattern + (input.path ? `  em ${shortPath(input.path)}` : "");
  if (input.url) return input.url;
  if (input.query) return input.query;
  if (input.description) return input.description;
  if (input.prompt) return String(input.prompt).slice(0, 120);
  const s = JSON.stringify(input);
  return s === "{}" ? "" : s.length > 120 ? s.slice(0, 120) + "…" : s;
}

/** Monta o patch de uma edição a partir do que existir: patch do motor ou entrada da ferramenta. */
function patchesFor(name: string, input: any, patch?: FilePatch): FilePatch[] {
  if (patch) return [patch];
  if (!input) return [];
  const path = input.file_path ?? input.path ?? input.filePath ?? input.TargetFile ?? "";
  if (name === "Edit" && input.old_string != null) return [makePatch(path, input.old_string, input.new_string ?? "")];
  if (name === "MultiEdit" && Array.isArray(input.edits))
    return input.edits.map((e: any) => makePatch(path, e.old_string ?? "", e.new_string ?? ""));
  if (input.content != null && typeof input.content === "string" && EDIT_TOOLS.includes(name))
    return [makePatch(path, null, input.content)];
  return [];
}

/** Claude devolve o Read com "   12→código"; tiramos a numeração para colorir. */
function stripReadNumbers(text: string) {
  const lines = text.split("\n");
  if (!lines.slice(0, 5).every((l) => !l || /^\s*\d+[→\t]/.test(l))) return null;
  return lines.map((l) => l.replace(/^\s*\d+[→\t]/, "")).join("\n");
}

function ToolItem({ item, cwd }: { item: Extract<Item, { kind: "tool" }>; cwd?: string }) {
  const patches = useMemo(() => patchesFor(item.name, item.input, item.patch), [item.name, item.input, item.patch]);
  const isEdit = patches.length > 0;
  const [open, setOpen] = useState(isEdit && !item.isError);
  const Icon = toolIcon(item.name);
  const pending = item.result === undefined;
  const isBash = item.name === "Bash" || /shell|command/i.test(item.name);
  const isRead = item.name === "Read";

  return (
    <div className={`tool ${item.isError ? "err" : ""} ${open ? "open" : ""}`}>
      <button className="tool-head" onClick={() => setOpen(!open)}>
        <ChevronRight size={14} className={`chev ${open ? "open" : ""}`} />
        <Icon size={14} />
        <span className="tool-name">{item.name}</span>
        <span className="tool-sum">{toolSummary(item.name, item.input)}</span>
        {isEdit && patches.length === 1 && patches[0].kind === "create" && <span className="diff2-tag">novo</span>}
        {isEdit && <Stats patches={patches} />}
        {pending && <span className="spinner" />}
        {item.isError && <span className="tool-err">erro</span>}
      </button>
      {open && (
        <div className="tool-body">
          {isEdit ? (
            <>
              {patches.map((p, i) => <DiffView key={i} patch={p} cwd={cwd} bare={patches.length === 1} />)}
              {item.isError && item.result && <OutputView text={item.result} error />}
            </>
          ) : isBash ? (
            <>
              <pre className="hl cmd"><code dangerouslySetInnerHTML={{ __html: "<span class='prompt'>$</span> " + highlightBlock(item.input?.command ?? item.input?.CommandLine ?? "", "bash") }} /></pre>
              {item.result !== undefined && <OutputView text={item.result} error={item.isError} />}
            </>
          ) : isRead && item.result ? (
            <OutputView text={stripReadNumbers(item.result) ?? item.result} lang={langFromPath(item.input?.file_path)} error={item.isError} />
          ) : (
            <>
              {item.input && Object.keys(item.input).length > 0 && (
                <pre className="hl"><code dangerouslySetInnerHTML={{ __html: highlightBlock(JSON.stringify(item.input, null, 2), "json") }} /></pre>
              )}
              {item.result !== undefined && <OutputView text={item.result} error={item.isError} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Stats({ patches }: { patches: FilePatch[] }) {
  let a = 0, r = 0;
  for (const p of patches) { const s = patchStats(p); a += s.added; r += s.removed; }
  return (
    <span className="tool-stats">
      {a > 0 && <span className="diff2-add">+{a}</span>}
      {r > 0 && <span className="diff2-del">−{r}</span>}
    </span>
  );
}

function Collapsible({ text, compact }: { text: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const Icon = compact ? Layers : Brain;
  return (
    <div className={`thinking ${compact ? "compact" : ""}`}>
      <button className="tool-head" onClick={() => setOpen(!open)}>
        <ChevronRight size={14} className={`chev ${open ? "open" : ""}`} />
        <Icon size={14} /> <span className="tool-name">{compact ? "Conversa compactada" : "Raciocínio"}</span>
        {compact && <span className="tool-sum">o contexto anterior foi resumido</span>}
      </button>
      {open && <div className="thinking-body">{compact ? <Markdown text={text} /> : text}</div>}
    </div>
  );
}

/** Pergunta com opções do agente (AskUserQuestion, specs/012). */
export function QuestionCard({ item, onAnswer }: {
  item: Extract<Item, { kind: "permission" }>;
  onAnswer: (choice: "allow" | "deny", respostas?: Record<string, string>) => void;
}) {
  const ps = useMemo(() => lerPerguntas(item.input), [item.input]);
  const [es, setEs] = useState<Record<number, Escolha>>({});
  // Sempre a escolha mais nova, mesmo com cliques seguidos antes de redesenhar.
  const esRef = useRef(es);
  const mudar = (f: (x: Record<number, Escolha>) => Record<number, Escolha>) => { const x = f(esRef.current); esRef.current = x; setEs(x); return x; };
  const [foco, setFoco] = useState(0);
  const done = item.resolved;
  const falta = faltam(ps, es);
  const enviar = (x = esRef.current) => { if (!faltam(ps, x)) onAnswer("allow", montarRespostas(ps, x)); };
  const clicar = (i: number, label: string) => {
    const x = mudar((v) => ({ ...v, [i]: escolher(ps[i], v[i], label) }));
    setFoco(i);
    if (respondeNoClique(ps)) enviar(x);
  };
  // Teclado (specs/012 e 019): 1–9 escolhem na pergunta em foco, Enter responde.
  const raiz = useAtalhoDoCartao(!done && ps.length > 0, (n) => {
    if (n === "enter") { if (falta) return false; enviar(); return true; }
    const p = ps[foco];
    if (!p || n > p.options.length) return false;
    clicar(foco, p.options[n - 1].label);
    // Opção única: já vai para a próxima pergunta.
    if (!p.multiSelect && foco < ps.length - 1) setFoco(foco + 1);
    return true;
  });
  useEffect(() => { if (!done) raiz.current?.scrollIntoView({ block: "nearest" }); }, [done]);

  if (!ps.length) return <PermissionCardSemPerguntas item={item} onAnswer={onAnswer} />;
  if (done) {
    const r = item.respostas ?? item.input?.answers ?? {};
    return (
      <div className="perm done pergunta-feita">
        <div className="perm-head"><MessageCircleQuestion size={15} /><b>{ps.length === 1 ? "Pergunta" : `${ps.length} perguntas`}</b>
          {done === "deny" && <span className="tool-sum">você preferiu não responder</span>}</div>
        {done !== "deny" && (
          <ul className="pergunta-resumo">
            {ps.map((p) => <li key={p.question}><span>{p.question}</span> <b>→ {r[p.question] ?? "—"}</b></li>)}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className="perm pergunta" ref={raiz} data-atalho tabIndex={-1}>
      <div className="perm-head"><MessageCircleQuestion size={15} /><b>{ps.length === 1 ? "O agente tem uma pergunta" : `O agente tem ${ps.length} perguntas`}</b></div>
      {ps.map((p, i) => (
        <div key={i} className={`pergunta-bloco ${foco === i ? "foco" : ""}`} onFocus={() => setFoco(i)} onMouseDown={() => setFoco(i)}>
          <div className="pergunta-titulo">
            {p.header && <span className="pergunta-tag">{p.header}</span>}
            <span>{p.question}</span>
            {p.multiSelect && <span className="faint pergunta-multi">marque quantas quiser</span>}
          </div>
          <div className="pergunta-opcoes">
            {p.options.map((o, j) => {
              const on = es[i]?.sel.includes(o.label);
              return (
                <button key={o.label} className={`pergunta-opcao ${on ? "on" : ""}`} onClick={() => clicar(i, o.label)}>
                  <span className={`pergunta-marca ${p.multiSelect ? "multi" : ""}`}>{on ? <Check size={11} /> : j < 9 ? j + 1 : ""}</span>
                  <span className="pergunta-txt"><b>{o.label}</b>{o.description && o.description !== o.label && <small>{o.description}</small>}</span>
                </button>
              );
            })}
            <input className="input pergunta-outro" placeholder="Outra resposta…" value={es[i]?.outro ?? ""}
              onChange={(e) => { const t = e.target.value; mudar((v) => ({ ...v, [i]: comOutro(p, v[i], t) })); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !falta) { e.preventDefault(); enviar(); } }} />
          </div>
        </div>
      ))}
      <div className="perm-actions">
        {!respondeNoClique(ps) || es[0]?.outro ? (
          <button className="btn primary" disabled={falta > 0} onClick={() => enviar()}>
            <Check size={14} /> {falta ? (falta === 1 ? "Falta 1 resposta" : `Faltam ${falta} respostas`) : "Responder"}
          </button>
        ) : <span className="faint pergunta-dica">Clique numa opção para responder (ou tecle 1–{Math.min(9, ps[0].options.length)})</span>}
        <button className="btn" onClick={() => onAnswer("deny")}>Pular</button>
      </div>
    </div>
  );
}

/** AskUserQuestion sem perguntas legíveis: responde como permissão. */
function PermissionCardSemPerguntas({ item, onAnswer }: { item: Extract<Item, { kind: "permission" }>; onAnswer: (c: "allow" | "deny") => void }) {
  return <PermissionCard item={{ ...item, canAlways: false }} onAnswer={(c) => onAnswer(c === "deny" ? "deny" : "allow")} />;
}

export function PermissionCard({
  item, onAnswer, cwd,
}: {
  item: Extract<Item, { kind: "permission" }>;
  onAnswer: (choice: "allow" | "always" | "deny") => void;
  cwd?: string;
}) {
  const done = item.resolved;
  const patches = useMemo(() => patchesFor(item.toolName, item.input), [item.toolName, item.input]);
  const cmd = item.input?.command;
  const site = !!pedidoDoNavegador(item.requestId);
  const opcoes = opcoesDoPedido(!!item.canAlways);
  const raiz = useAtalhoDoCartao(!done, (n) => {
    const escolha = n === "enter" ? undefined : opcoes[n - 1];
    if (!escolha) return false;
    onAnswer(escolha);
    return true;
  });
  const tecla = (e: "allow" | "always" | "deny") => <kbd className="atalho">{opcoes.indexOf(e) + 1}</kbd>;
  return (
    <div className={`perm ${done ? "done" : ""}`} ref={raiz} data-atalho={done ? undefined : true}>
      <div className="perm-head">
        <ShieldAlert size={15} />
        <b>{item.toolName}</b>
        <span className="tool-sum">{toolSummary(item.toolName, item.input)}</span>
      </div>
      {!done && (
        <div className="perm-body">
          {patches.length ? patches.map((p, i) => <DiffView key={i} patch={p} cwd={cwd} />)
            : cmd ? <pre className="hl cmd"><code dangerouslySetInnerHTML={{ __html: "<span class='prompt'>$</span> " + highlightBlock(cmd, "bash") }} /></pre>
            : site ? <p className="perm-txt">O agente quer usar <b>{item.input?.url}</b> no navegador integrado. Ele vê o que você vê logado e pode clicar e escrever. "Sempre" vale para este projeto.</p>
            : item.input && Object.keys(item.input).length ? <pre className="hl"><code dangerouslySetInnerHTML={{ __html: highlightBlock(JSON.stringify(item.input, null, 2), "json") }} /></pre>
            : null}
        </div>
      )}
      {done ? (
        <div className="perm-result">
          {done === "deny" ? "Negado" : done === "always" ? `Permitido (sempre ${site ? "neste projeto" : "nesta sessão"})` : "Permitido"}{item.via === "aviso" ? " pelo aviso" : item.via === "fila" ? " pela fila de pedidos" : item.via === "telinha" ? " pela telinha flutuante" : ""}
        </div>
      ) : (
        <div className="perm-actions">
          <button className="btn primary" onClick={() => onAnswer("allow")}>{tecla("allow")} <Check size={14} /> Permitir</button>
          {item.canAlways ? (
            <button className="btn" onClick={() => onAnswer("always")}>{tecla("always")} <CheckCheck size={14} /> Sempre</button>
          ) : null}
          <button className="btn danger" onClick={() => onAnswer("deny")}>{tecla("deny")} <X size={14} /> Negar</button>
        </div>
      )}
    </div>
  );
}

export const MessageItem = memo(function MessageItem({
  item, onPermission, cwd,
}: {
  item: Item;
  onPermission: (choice: "allow" | "always" | "deny", respostas?: Record<string, string>) => void;
  cwd?: string;
}) {
  switch (item.kind) {
    case "user":
      return <UserMessage item={item} />;
    case "text":
      return <div className="msg assistant"><Markdown text={item.text} /></div>;
    case "thinking":
      return <Collapsible text={item.text} />;
    case "compact":
      return <Collapsible text={item.text} compact />;
    case "tool":
      return <ToolItem item={item} cwd={cwd} />;
    case "permission":
      if (ehPerguntaComOpcoes(item.toolName)) return <QuestionCard item={item} onAnswer={onPermission} />;
      return <PermissionCard item={item} onAnswer={onPermission} cwd={cwd} />;
    case "notice":
      return (
        <div className={`notice ${item.tone}`}>
          {item.tone === "error" ? <AlertTriangle size={14} /> : <Info size={14} />} {item.text}
        </div>
      );
  }
});

/** Mensagem da pessoa: anexos à vista e texto longo recolhido (specs/013). */
function UserMessage({ item }: { item: Extract<Item, { kind: "user" }> }) {
  const [aberta, setAberta] = useState(false);
  const texto = item.resumo ?? item.text;
  const longa = !item.resumo && ehLonga(item.text);
  return (
    <div className="msg user">
      <div className="bubble">
        {item.anexos && (
          <div className="bubble-anexos">
            {item.anexos.map((a, i) => a.miniatura
              ? <img key={i} src={a.miniatura} alt={a.nome} title={a.nome} />
              : <span key={i} className="anexo">{a.tipo === "pasta" ? <Folder size={13} /> : <FileText size={13} />} {a.nome}</span>)}
          </div>
        )}
        {longa ? <div className={aberta ? undefined : "recolhida"}>{texto}</div> : texto}
        {longa && <button className="ver-tudo" onClick={() => setAberta(!aberta)}>{aberta ? "Mostrar menos" : "Mostrar tudo"}</button>}
        {item.resumo && item.resumo !== item.text && (
          <details className="user-instr"><summary>Instruções enviadas</summary><pre>{item.text}</pre></details>
        )}
      </div>
    </div>
  );
}

/** Várias ações seguidas numa linha só: mostra a atual enquanto roda e o resumo no fim. */
export function GrupoDeAcoes({ itens, rodando, cwd }: { itens: Item[]; rodando: boolean; cwd?: string }) {
  const [open, setOpen] = useState(false);
  const r = resumoDasAcoes(itens);
  const atual = acaoAtual(itens)!;
  const Icon = rodando ? toolIcon(atual.name) : CheckCheck;
  return (
    <div className="grupo-acoes">
      <div className={`tool ${open ? "open" : ""}`}>
        <button className="tool-head" onClick={() => setOpen(!open)}>
          <ChevronRight size={14} className={`chev ${open ? "open" : ""}`} />
          <Icon size={14} />
          {rodando ? (
            <><span className="tool-name">{atual.name}</span><span className="tool-sum">{toolSummary(atual.name, atual.input)}</span></>
          ) : (
            <><span className="tool-name">{r.total} ações</span><span className="tool-sum">{r.texto}</span></>
          )}
          {r.erros > 0 && <span className="tool-err">{r.erros === 1 ? "1 erro" : `${r.erros} erros`}</span>}
          {rodando && <><span className="grupo-num">{r.total}</span><span className="spinner" /></>}
        </button>
      </div>
      {open && (
        <div className="grupo-itens">
          {itens.map((it, i) => <MessageItem key={i} item={it} cwd={cwd} onPermission={() => {}} />)}
        </div>
      )}
    </div>
  );
}
