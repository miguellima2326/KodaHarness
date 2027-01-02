// Entra em toda página do navegador integrado antes dela (specs/032).
(() => {
  const TRAVA = Symbol.for("koda.trava"), CONSOLE = Symbol.for("koda.console");
  // Enquanto o agente usa, o mouse e o teclado da pessoa não chegam à página; rolar pode.
  // O que o agente faz vem de código (`isTrusted` falso) e passa.
  for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "keydown", "keypress", "keyup", "beforeinput", "paste", "drop", "touchstart"])
    window.addEventListener(t, (e) => { if (window[TRAVA] && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true, passive: false });
  // O WebKit não traz os atalhos de navegador; no Windows eles já existem.
  if (!/Windows/.test(navigator.userAgent)) window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || !e.isTrusted) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "F5" || (ctrl && !e.altKey && !e.shiftKey && e.key === "r")) { e.preventDefault(); location.reload(); }
    else if (e.altKey && !ctrl && e.key === "ArrowLeft") { e.preventDefault(); history.back(); }
    else if (e.altKey && !ctrl && e.key === "ArrowRight") { e.preventDefault(); history.forward(); }
  });
  // O console, para o agente. As funções só são trocadas no que roda neste computador: nos outros
  // sites isso pareceria coisa de robô.
  const linhas = [];
  Object.defineProperty(window, CONSOLE, { value: linhas });
  const guardar = (tipo, partes) => {
    const t = partes.map((p) => { try { return typeof p === "string" ? p : p instanceof Error ? p.stack || String(p) : JSON.stringify(p) ?? String(p); } catch { return String(p); } }).join(" ");
    linhas.push(`${tipo}: ${t.slice(0, 2000)}`);
    if (linhas.length > 200) linhas.shift();
  };
  window.addEventListener("error", (e) => { if (e.message) guardar("erro", [`${e.message} (${e.filename}:${e.lineno})`]); });
  window.addEventListener("unhandledrejection", (e) => {
    // O Tauri tenta falar com o Koda em toda página e é recusado: não é erro dela.
    if (/webview "nav-/.test(String(e.reason))) e.preventDefault(); else guardar("erro", ["promessa rejeitada:", e.reason]);
  });
  if (/^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(location.hostname))
    for (const t of ["log", "info", "warn", "error", "debug"]) {
      const f = console[t];
      console[t] = function (...a) { guardar(t, a); return f.apply(this, a); };
    }
})();
