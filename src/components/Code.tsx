import { Fragment, memo, useMemo, useState, type ReactNode } from "react";
import { Copy, Check, FilePlus2, FilePen, MessageSquarePlus } from "lucide-react";
import type { FilePatch } from "../types";
import { highlightBlock, highlightLines, langFromPath, normalizeLang } from "../highlight";

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="code-copy" title="Copiar"
      onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1200); }}
    >
      {ok ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

/** Bloco de código do markdown, com linguagem e botão de copiar. */
export const CodeBlock = memo(function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const l = normalizeLang(lang);
  const html = useMemo(() => highlightBlock(code.replace(/\n$/, ""), l), [code, l]);
  return (
    <div className="codeblock">
      <div className="codeblock-head">
        <span>{lang || "texto"}</span>
        <CopyBtn text={code} />
      </div>
      <pre className="hl"><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </div>
  );
});

function shortPath(p: string, cwd?: string) {
  if (cwd && p.startsWith(cwd + "/")) return p.slice(cwd.length + 1);
  const parts = p.split(/[\\/]/);
  return parts.length > 4 ? "…/" + parts.slice(-3).join("/") : p;
}

const COLLAPSE_AT = 80;

/** Diff no estilo do terminal: número da linha, - em vermelho, + em verde, sintaxe colorida. */
export function patchStats(patch: FilePatch) {
  let added = 0, removed = 0;
  for (const h of patch.hunks) for (const l of h.lines) { if (l.startsWith("+")) added++; else if (l.startsWith("-")) removed++; }
  return { added, removed };
}

export type LineRef = { line: number; side: "old" | "new"; text: string };

export const DiffView = memo(function DiffView({ patch, cwd, bare, onLine, after, full }: {
  patch: FilePatch; cwd?: string; bare?: boolean;
  /** Clique numa linha (para comentar). */
  onLine?: (r: LineRef) => void;
  /** Conteúdo extra mostrado logo abaixo de uma linha (comentários). */
  after?: (r: LineRef) => ReactNode;
  full?: boolean;
}) {
  const [all, setAll] = useState(false);
  const lang = langFromPath(patch.path);

  const { rows, added, removed } = useMemo(() => {
    type Row = { kind: "add" | "del" | "ctx" | "gap"; old?: number; neu?: number; html: string; raw: string };
    const rows: Row[] = [];
    let added = 0, removed = 0;
    patch.hunks.forEach((h, hi) => {
      if (hi > 0) rows.push({ kind: "gap", html: "", raw: "" });
      // Colore as linhas "antes" e "depois" separadamente, para manter o contexto da linguagem.
      const oldSide = h.lines.filter((l) => !l.startsWith("+")).map((l) => l.slice(1));
      const newSide = h.lines.filter((l) => !l.startsWith("-")).map((l) => l.slice(1));
      const oldHtml = highlightLines(oldSide.join("\n"), lang);
      const newHtml = highlightLines(newSide.join("\n"), lang);
      let o = h.oldStart, n = h.newStart, oi = 0, ni = 0;
      for (const l of h.lines) {
        if (l.startsWith("+")) { rows.push({ kind: "add", neu: n++, html: newHtml[ni++] ?? "", raw: l.slice(1) }); added++; }
        else if (l.startsWith("-")) { rows.push({ kind: "del", old: o++, html: oldHtml[oi++] ?? "", raw: l.slice(1) }); removed++; }
        else { rows.push({ kind: "ctx", old: o++, neu: n++, html: newHtml[ni++] ?? "", raw: l.slice(1) }); oi++; }
      }
    });
    return { rows, added, removed };
  }, [patch, lang]);

  const shown = full || all || rows.length <= COLLAPSE_AT ? rows : rows.slice(0, 40);
  const Icon = patch.kind === "create" ? FilePlus2 : FilePen;

  return (
    <div className={`diff2 ${bare ? "bare" : ""}`}>
      {!bare && <div className="diff2-head">
        <Icon size={13} />
        <span className="diff2-path" title={patch.path}>{shortPath(patch.path, cwd)}</span>
        {patch.kind === "create" && <span className="diff2-tag">novo</span>}
        <span className="grow" />
        {added > 0 && <span className="diff2-add">+{added}</span>}
        {removed > 0 && <span className="diff2-del">−{removed}</span>}
      </div>}
      <div className="diff2-body">
        <table>
          <tbody>
            {shown.map((r, i) => {
              if (r.kind === "gap") return <tr key={i} className="gap"><td colSpan={4}>⋯</td></tr>;
              const ref: LineRef = r.kind === "del" ? { line: r.old!, side: "old", text: r.raw } : { line: r.neu!, side: "new", text: r.raw };
              const extra = after?.(ref);
              return (
                <Fragment key={i}>
                  <tr className={`${r.kind} ${onLine ? "can-note" : ""}`} onClick={onLine ? () => onLine(ref) : undefined}>
                    <td className="ln">{r.old ?? ""}</td>
                    <td className="ln">{r.neu ?? ""}</td>
                    <td className="sign">{onLine && <MessageSquarePlus size={11} className="note-ico" />}{r.kind === "add" ? "+" : r.kind === "del" ? "−" : ""}</td>
                    <td className="src" dangerouslySetInnerHTML={{ __html: r.html || " " }} />
                  </tr>
                  {extra && <tr className="note-row"><td colSpan={4}>{extra}</td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {shown.length < rows.length && (
          <button className="diff2-more" onClick={() => setAll(true)}>Mostrar mais {rows.length - shown.length} linhas</button>
        )}
      </div>
    </div>
  );
});

/** Saída de comando / arquivo lido, com números de linha opcionais. */
export function OutputView({ text, lang, error }: { text: string; lang?: string; error?: boolean }) {
  const [all, setAll] = useState(false);
  const lines = text.split("\n");
  const cut = !all && lines.length > 60;
  const body = cut ? lines.slice(0, 40).join("\n") : text;
  const html = useMemo(() => (lang ? highlightBlock(body, lang) : null), [body, lang]);
  return (
    <div className={`output ${error ? "err" : ""}`}>
      {html ? <pre className="hl"><code dangerouslySetInnerHTML={{ __html: html }} /></pre> : <pre>{body || "(sem saída)"}</pre>}
      {cut && <button className="diff2-more" onClick={() => setAll(true)}>Mostrar mais {lines.length - 40} linhas</button>}
    </div>
  );
}
