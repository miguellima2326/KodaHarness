import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { remoteDe } from "../remote";
import { abrirFora } from "../abrir";
import { aoMudarCores, coresAtuais } from "../tema";
import "@xterm/xterm/css/xterm.css";

/** Um terminal por id: continua vivo (com o histórico) quando a tela troca de sessão. */
type Entry = { term: XTerm; fit: FitAddon; el: HTMLDivElement; alive: boolean; started: boolean; cwd: string };
const terms = new Map<string, Entry>();
let listening = false;
/** Quem acompanha a saída de cada terminal (preparação e Rodar, specs/006). */
const observadores = new Map<string, Set<(texto: string) => void>>();

function css(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** O cursor e a seleção seguem o destaque; as cores que os programas usam, não (specs/023). */
function temaDoTerminal() {
  const c = coresAtuais();
  return {
    background: css("--panel", "#17181c"),
    foreground: css("--text", "#ececee"),
    cursor: c.texto,
    cursorAccent: "#17181c",
    selectionBackground: `${c.texto}33`,
    black: "#26282e", brightBlack: "#676973",
    red: "#f0707f", brightRed: "#f48e99",
    green: "#8fd16a", brightGreen: c.verdeTerminal,
    yellow: "#f2c25c", brightYellow: "#f6d48a",
    blue: "#8ab4f0", brightBlue: "#a9c8f5",
    magenta: "#c3a6f0", brightMagenta: "#d7c4f5",
    cyan: "#7fd4d0", brightCyan: "#a6e3e0",
    white: "#d9dade", brightWhite: "#ffffff",
  };
}

aoMudarCores(() => { for (const { term } of terms.values()) term.options.theme = temaDoTerminal(); });

function decode(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function ensureListener() {
  if (listening) return;
  listening = true;
  listen<{ id: string; data: string }>("pty-data", (e) => {
    const bytes = decode(e.payload.data);
    terms.get(e.payload.id)?.term.write(bytes);
    const obs = observadores.get(e.payload.id);
    if (obs?.size) { const txt = new TextDecoder().decode(bytes); for (const f of obs) f(txt); }
  });
  listen<string>("pty-exit", (e) => {
    const t = terms.get(e.payload);
    if (!t) return;
    t.alive = false;
    t.term.write("\r\n\x1b[2m[terminal encerrado — tecle Enter para abrir de novo]\x1b[0m\r\n");
  });
}

async function openPty(id: string, t: Entry) {
  t.alive = true;
  let r;
  try { r = remoteDe(t.cwd); } catch (err) { t.alive = false; t.term.write(`\x1b[31m${err}\x1b[0m\r\n`); return; }
  await invoke("pty_open", { id, cwd: r.path, cols: t.term.cols, rows: t.term.rows, remote: r.remote }).catch((err) => {
    t.alive = false;
    t.term.write(`\x1b[31mNão consegui abrir o terminal: ${err}\x1b[0m\r\n`);
  });
}

function getTerm(id: string, cwd: string): Entry {
  let t = terms.get(id);
  if (t) return t;
  ensureListener();
  const term = new XTerm({
    fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Mono", Consolas, Menlo, monospace',
    fontSize: 13,
    lineHeight: 1.2,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 5000,
    // O padrão do xterm abre uma janela do próprio Koda.
    linkHandler: { activate: (_, url) => { abrirFora(url).catch(() => {}); } },
    theme: temaDoTerminal(),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const el = document.createElement("div");
  el.className = "term-host";
  term.open(el);
  const entry: Entry = { term, fit, el, alive: false, started: false, cwd };
  term.onData((data) => {
    if (!entry.alive) {
      if (data === "\r") { term.clear(); openPty(id, entry); }
      return;
    }
    invoke("pty_write", { id, data }).catch(() => {});
  });
  term.onResize(({ cols, rows }) => { if (entry.alive) invoke("pty_resize", { id, cols, rows }).catch(() => {}); });
  terms.set(id, entry);
  return entry;
}

/** Acompanha a saída de um terminal; devolve a função que para de acompanhar. */
export function observar(id: string, f: (texto: string) => void): () => void {
  if (!observadores.has(id)) observadores.set(id, new Set());
  observadores.get(id)!.add(f);
  return () => { observadores.get(id)?.delete(f); };
}

/**
 * Abre (se preciso) um terminal sem precisar estar na tela e digita o comando nele.
 * Quando a aba for mostrada, o terminal aparece com tudo o que já rodou (specs/006).
 */
export async function rodarNoTerminal(id: string, cwd: string, comando: string) {
  const t = getTerm(id, cwd);
  if (!t.alive) {
    t.started = true;
    await openPty(id, t);
  }
  if (t.alive) await invoke("pty_write", { id, data: comando + "\r" }).catch(() => {});
}

export function closeTerminal(id: string) {
  const t = terms.get(id);
  if (!t) return;
  invoke("pty_close", { id }).catch(() => {});
  observadores.delete(id);
  t.term.dispose();
  terms.delete(id);
}

/** O terminal está aberto e com o shell rodando? */
export const terminalVivo = (id: string) => !!terms.get(id)?.alive;

/** Digita um comando num terminal já aberto (como se a pessoa tivesse digitado). */
export function digitar(id: string, comando: string) {
  if (terms.get(id)?.alive) invoke("pty_write", { id, data: comando + "\r" }).catch(() => {});
}

/**
 * `command`: digitado no shell assim que ele abre (usado por Instalar/Entrar, specs/003).
 * Fica visível no terminal, e a pessoa pode interromper com Ctrl+C.
 */
export function TerminalPane({ id, cwd, focus, command }: { id: string; cwd: string; focus?: boolean; command?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = box.current!;
    const t = getTerm(id, cwd);
    host.appendChild(t.el);
    const doFit = () => { try { t.fit.fit(); } catch { /* ainda sem tamanho */ } };
    requestAnimationFrame(() => {
      doFit();
      if (!t.started) {
        t.started = true;
        openPty(id, t).then(() => { if (command && t.alive) invoke("pty_write", { id, data: command + "\r" }).catch(() => {}); });
      }
      if (focus) t.term.focus();
    });
    const ro = new ResizeObserver(doFit);
    ro.observe(host);
    return () => { ro.disconnect(); if (t.el.parentElement === host) host.removeChild(t.el); };
  }, [id, cwd, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="term-box" ref={box} />;
}
