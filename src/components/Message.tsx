import { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ChevronRight, Terminal, FileText, FilePen, Search, Globe, Bot, Wrench, Brain,
  ShieldAlert, Layers, Check, X, CheckCheck, AlertTriangle, Info, ListTodo,
} from "lucide-react";
import type { FilePatch, Item } from "../types";
import { makePatch } from "../engines/base";
import { CodeBlock, DiffView, OutputView, patchStats } from "./Code";
import { highlightBlock, langFromPath } from "../highlight";

export const Markdown = memo(({ text }: { text: string }) => (
  <div className="md">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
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
  return (
    <div className={`perm ${done ? "done" : ""}`}>
      <div className="perm-head">
        <ShieldAlert size={15} />
        <b>{item.toolName}</b>
        <span className="tool-sum">{toolSummary(item.toolName, item.input)}</span>
      </div>
      {!done && (
        <div className="perm-body">
          {patches.length ? patches.map((p, i) => <DiffView key={i} patch={p} cwd={cwd} />)
            : cmd ? <pre className="hl cmd"><code dangerouslySetInnerHTML={{ __html: "<span class='prompt'>$</span> " + highlightBlock(cmd, "bash") }} /></pre>
            : item.input && Object.keys(item.input).length ? <pre className="hl"><code dangerouslySetInnerHTML={{ __html: highlightBlock(JSON.stringify(item.input, null, 2), "json") }} /></pre>
            : null}
        </div>
      )}
      {done ? (
        <div className="perm-result">
          {done === "deny" ? "Negado" : done === "always" ? "Permitido (sempre nesta sessão)" : "Permitido"}{item.via === "aviso" ? " pelo aviso" : item.via === "fila" ? " pela fila de pedidos" : ""}
        </div>
      ) : (
        <div className="perm-actions">
          <button className="btn primary" onClick={() => onAnswer("allow")}><Check size={14} /> Permitir</button>
          {item.canAlways ? (
            <button className="btn" onClick={() => onAnswer("always")}><CheckCheck size={14} /> Sempre</button>
          ) : null}
          <button className="btn danger" onClick={() => onAnswer("deny")}><X size={14} /> Negar</button>
        </div>
      )}
    </div>
  );
}

export const MessageItem = memo(function MessageItem({
  item, onPermission, cwd,
}: {
  item: Item;
  onPermission: (choice: "allow" | "always" | "deny") => void;
  cwd?: string;
}) {
  switch (item.kind) {
    case "user":
      return (
        <div className="msg user">
          <div className="bubble">
            {item.resumo ?? item.text}
            {item.resumo && item.resumo !== item.text && (
              <details className="user-instr"><summary>Instruções enviadas</summary><pre>{item.text}</pre></details>
            )}
          </div>
        </div>
      );
    case "text":
      return <div className="msg assistant"><Markdown text={item.text} /></div>;
    case "thinking":
      return <Collapsible text={item.text} />;
    case "compact":
      return <Collapsible text={item.text} compact />;
    case "tool":
      return <ToolItem item={item} cwd={cwd} />;
    case "permission":
      return <PermissionCard item={item} onAnswer={onPermission} cwd={cwd} />;
    case "notice":
      return (
        <div className={`notice ${item.tone}`}>
          {item.tone === "error" ? <AlertTriangle size={14} /> : <Info size={14} />} {item.text}
        </div>
      );
  }
});
