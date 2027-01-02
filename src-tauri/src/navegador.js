// O que o agente faz dentro da página (specs/032). O Rust junta a chamada no fim e roda tudo de uma
// vez; o resultado volta como texto. Roda no mundo da página: nada daqui é de confiança, só dado.
const MAX = 200000;
const guarda = (window[Symbol.for("koda.refs")] ??= { ids: new WeakMap(), refs: new Map(), n: 0 });
const limpo = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const curto = (t, n = 160) => (t.length > n ? t.slice(0, n) + "…" : t);
const jan = (el) => el.ownerDocument.defaultView;

function refDe(el) {
  let id = guarda.ids.get(el);
  if (!id) {
    id = "e" + ++guarda.n;
    guarda.ids.set(el, id);
    guarda.refs.set(id, new WeakRef(el));
  }
  return id;
}
function achar(id) {
  const el = guarda.refs.get(id)?.deref();
  if (!el?.isConnected) throw new Error("Esse elemento não está mais na página. Chame navegador_ler de novo.");
  return el;
}

/* ---------- ler ---------- */

const PAPEIS = { A: "link", BUTTON: "botão", SUMMARY: "botão", SELECT: "lista", TEXTAREA: "campo" };
const TIPOS = { checkbox: "caixa", radio: "opção", submit: "botão", button: "botão", reset: "botão", image: "botão", file: "arquivo", range: "controle" };
const ACIONAVEIS = { button: "botão", link: "link", checkbox: "caixa", radio: "opção", switch: "chave", tab: "aba", menuitem: "item", menuitemcheckbox: "item", menuitemradio: "item", option: "opção", combobox: "campo", textbox: "campo", searchbox: "campo", slider: "controle", treeitem: "item" };
const FORA = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "SVG", "CANVAS", "OBJECT", "EMBED"]);

function papel(el, estilo) {
  const p = ACIONAVEIS[el.getAttribute("role")];
  if (p) return p;
  if (el.tagName === "A") return el.hasAttribute("href") ? "link" : null;
  if (el.tagName === "INPUT") return el.type === "hidden" ? null : TIPOS[el.type] ?? "campo";
  if (PAPEIS[el.tagName]) return PAPEIS[el.tagName];
  if (el.isContentEditable && !el.parentElement?.isContentEditable) return "campo";
  // Botão feito com <div>: o cursor de mãozinha começa nele.
  if (el.hasAttribute("onclick")) return "clicável";
  if (estilo.cursor === "pointer" && el.parentElement && jan(el).getComputedStyle(el.parentElement).cursor !== "pointer" && el.tagName !== "LABEL") return "clicável";
  return null;
}
function nome(el) {
  const ids = el.getAttribute("aria-labelledby");
  const por = ids && limpo(ids.split(/\s+/).map((i) => el.ownerDocument.getElementById(i)?.textContent ?? "").join(" "));
  const botao = el.tagName === "INPUT" && /^(submit|button|reset)$/.test(el.type);
  const campo = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
  return curto(limpo(
    por || el.getAttribute("aria-label") || (botao && el.value) || (el.labels?.length && el.labels[0].innerText)
    || (!campo && (el.innerText || el.querySelector?.("img[alt]")?.alt || el.querySelector?.("svg title")?.textContent))
    || el.placeholder || el.title || el.alt || (campo && el.name) || "",
  ));
}
function detalhes(el) {
  const d = [];
  if (el.type === "password") d.push(el.value ? "preenchido" : "vazio");
  else if (el.tagName === "SELECT") {
    d.push(`escolhido: ${JSON.stringify(limpo(el.selectedOptions[0]?.text))}`);
    const o = [...el.options].slice(0, 30).map((x) => curto(limpo(x.text), 40));
    d.push(`opções: ${o.join(" | ")}${el.options.length > 30 ? " | …" : ""}`);
  } else if (/^(checkbox|radio)$/.test(el.type)) d.push(el.checked ? "marcado" : "desmarcado");
  else if ((el.tagName === "INPUT" && !TIPOS[el.type]) || el.tagName === "TEXTAREA") { if (el.value) d.push(`valor: ${JSON.stringify(curto(el.value, 300))}`); }
  else if (el.isContentEditable) { const t = limpo(el.innerText); if (t) d.push(`valor: ${JSON.stringify(curto(t, 300))}`); }
  for (const [a, t] of [["aria-checked", "marcado"], ["aria-selected", "selecionado"], ["aria-expanded", "aberto"]]) if (el.getAttribute(a) === "true") d.push(t);
  if (el.disabled || el.getAttribute("aria-disabled") === "true") d.push("desativado");
  if (el.tagName === "A") {
    const h = el.href;
    if (/^https?:/.test(h)) d.push("→ " + curto(h.startsWith(location.origin + "/") ? h.slice(location.origin.length) : h, 120));
  }
  return d.length ? " " + d.join(", ") : "";
}

function texto() {
  const linhas = [];
  let linha = "", total = 0;
  const fechar = () => {
    const t = limpo(linha);
    linha = "";
    if (t) { linhas.push(t); total += t.length + 1; }
  };
  const visitar = (no) => {
    if (total > MAX) return;
    if (no.nodeType === 3) { linha += no.data; return; }
    if (no.nodeType !== 1 || FORA.has(no.tagName.toUpperCase())) return;
    const estilo = jan(no).getComputedStyle(no);
    if (estilo.display === "none" || no.getAttribute("aria-hidden") === "true") return;
    const visivel = estilo.visibility === "visible" && estilo.opacity !== "0";
    // `contents` e filhos visíveis de um pai escondido ainda contam; por isso só o próprio nó é pulado.
    const p = visivel || no.type === "file" || /^(checkbox|radio)$/.test(no.type) ? papel(no, estilo) : null;
    if (p) {
      fechar();
      linhas.push(`[${refDe(no)}] ${p} ${JSON.stringify(nome(no))}${detalhes(no)}`);
      total += linhas[linhas.length - 1].length + 1;
      // Cartão inteiro clicável: o que há dentro dele também interessa.
      if (!no.querySelector?.("a[href],button,input,select,textarea,[role=button]")) return;
    }
    if (no.tagName === "IFRAME") {
      let d = null;
      try { d = no.contentDocument; } catch { /* outro site */ }
      fechar();
      if (d?.body) visitar(d.body);
      else if (no.offsetWidth > 30 && no.offsetHeight > 30) linhas.push(`(quadro de outro site, não dá para ler: ${curto(no.title || no.src, 100)})`);
      return;
    }
    if (estilo.visibility !== "visible" && !no.childElementCount) return;
    const bloco = !/^inline/.test(estilo.display) && estilo.display !== "contents";
    if (bloco || no.tagName === "BR") fechar();
    const titulo = /^H([1-6])$/.exec(no.tagName);
    if (titulo) linha += "#".repeat(+titulo[1]) + " ";
    else if (no.tagName === "LI") linha += "- ";
    else if (/^T[DH]$/.test(no.tagName)) linha += " | ";
    else if (no.tagName === "IMG" && no.alt) linha += ` (imagem: ${curto(no.alt, 100)}) `;
    const filhos = no.shadowRoot ? no.shadowRoot.childNodes : no.tagName === "SLOT" && no.assignedNodes().length ? no.assignedNodes() : no.childNodes;
    for (const f of filhos) visitar(f);
    if (bloco) fechar();
  };
  if (document.body) visitar(document.body);
  fechar();
  return linhas.join("\n");
}
const ler = () => ({ endereco: location.href, titulo: document.title, texto: texto() });

/* ---------- agir ---------- */

function preparar(id) {
  const el = achar(id);
  if (el.disabled) throw new Error("Esse elemento está desativado.");
  el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  return el;
}
function clicar(id) {
  const el = preparar(id);
  if (el.type === "file") throw new Error("Escolher arquivo precisa da pessoa: peça que ela use Assumir controle.");
  const r = el.getBoundingClientRect(), V = jan(el);
  const base = { bubbles: true, cancelable: true, composed: true, view: V, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, detail: 1 };
  const ponteiro = { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true };
  // No que está desenhado por cima dentro do elemento, como um clique de verdade.
  const topo = el.ownerDocument.elementFromPoint(base.clientX, base.clientY);
  const alvo = topo && el.contains(topo) ? topo : el;
  alvo.dispatchEvent(new V.PointerEvent("pointerover", ponteiro));
  alvo.dispatchEvent(new V.MouseEvent("mouseover", base));
  alvo.dispatchEvent(new V.PointerEvent("pointermove", ponteiro));
  alvo.dispatchEvent(new V.MouseEvent("mousemove", base));
  alvo.dispatchEvent(new V.PointerEvent("pointerdown", { ...ponteiro, buttons: 1 }));
  if (alvo.dispatchEvent(new V.MouseEvent("mousedown", { ...base, buttons: 1 }))) el.focus({ preventScroll: true });
  alvo.dispatchEvent(new V.PointerEvent("pointerup", ponteiro));
  alvo.dispatchEvent(new V.MouseEvent("mouseup", base));
  if (typeof alvo.click === "function") alvo.click();
  else alvo.dispatchEvent(new V.MouseEvent("click", base));
}

const eTexto = (el) => el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|url|tel|email|password|number|)$/.test(el.type));
function trocarValor(el, v) {
  // Direto no protótipo: o React e parecidos vigiam o `value` do próprio elemento.
  const P = el.tagName === "TEXTAREA" ? jan(el).HTMLTextAreaElement : jan(el).HTMLInputElement;
  Object.getOwnPropertyDescriptor(P.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function escrever(id, valor, enter) {
  const el = preparar(id), doc = el.ownerDocument;
  if (el.type === "file" || /^(checkbox|radio)$/.test(el.type)) throw new Error("Não dá para escrever nesse elemento.");
  if (el.readOnly) throw new Error("Esse campo é só de leitura.");
  el.focus({ preventScroll: true });
  const campo = /^(INPUT|TEXTAREA)$/.test(el.tagName);
  if (campo) {
    if (eTexto(el)) {
      el.select();
      if (valor ? !doc.execCommand("insertText", false, valor) : el.value && !doc.execCommand("delete")) trocarValor(el, valor);
      if (limpo(el.value) !== limpo(valor) && (el.maxLength < 0 || valor.length <= el.maxLength)) trocarValor(el, valor);
    } else trocarValor(el, valor);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (el.isContentEditable) {
    jan(el).getSelection().selectAllChildren(el);
    doc.execCommand(valor ? "insertText" : "delete", false, valor);
  } else throw new Error("Não dá para escrever nesse elemento.");
  if (enter) tecla("Enter");
}
function escolher(id, opcao) {
  const el = preparar(id);
  if (el.tagName !== "SELECT") throw new Error("Isso não é uma lista. Clique nela e depois na opção.");
  const o = [...el.options].find((x) => limpo(x.text) === limpo(opcao)) ?? [...el.options].find((x) => x.value === opcao);
  if (!o) throw new Error("Não há essa opção. As que existem: " + [...el.options].slice(0, 40).map((x) => limpo(x.text)).join(" | "));
  if (o.disabled) throw new Error("Essa opção está desativada.");
  o.selected = true;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

const CODIGOS = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46, Space: 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
/** Um evento de tecla feito por código não faz nada sozinho: o que o navegador faria é imitado aqui. */
function tecla(nomeTecla) {
  const partes = nomeTecla.split("+"), ultima = partes.pop();
  const mod = (...n) => partes.some((p) => n.includes(p.toLowerCase()));
  const key = ultima === "Space" ? " " : ultima === "Esc" ? "Escape" : ultima;
  const letra = [...key].length === 1;
  if (!letra && !CODIGOS[key] && !/^F\d{1,2}$/.test(key)) throw new Error("Tecla desconhecida: " + ultima);
  let doc = document, el = doc.activeElement ?? doc.body;
  while (el?.shadowRoot?.activeElement || el?.tagName === "IFRAME") {
    try { const d = el.contentDocument; if (d?.activeElement) { doc = d; el = d.activeElement; continue; } } catch { break; }
    if (!el.shadowRoot?.activeElement) break;
    el = el.shadowRoot.activeElement;
  }
  const ctrl = mod("control", "ctrl", "meta"), shift = mod("shift");
  const keyCode = CODIGOS[ultima] ?? CODIGOS[key] ?? (letra ? key.toUpperCase().charCodeAt(0) : 111 + +key.slice(1));
  const o = { key, code: letra ? (/[a-z]/i.test(key) ? "Key" + key.toUpperCase() : /\d/.test(key) ? "Digit" + key : key === " " ? "Space" : "") : key, keyCode, which: keyCode, ctrlKey: mod("control", "ctrl"), shiftKey: shift, altKey: mod("alt"), metaKey: mod("meta"), bubbles: true, cancelable: true, composed: true };
  const segue = el.dispatchEvent(new KeyboardEvent("keydown", o));
  const escreve = eTexto(el) || el.isContentEditable;
  if (segue && (key === "Enter" || (letra && !ctrl && !o.altKey)) && !el.dispatchEvent(new KeyboardEvent("keypress", { ...o, charCode: letra ? key.charCodeAt(0) : 13 }))) { /* a página cuidou */ }
  else if (segue) {
    if (key === "Enter") {
      if (el.tagName === "TEXTAREA" || el.isContentEditable) doc.execCommand("insertText", false, "\n");
      else if (/^(A|BUTTON|SUMMARY)$/.test(el.tagName)) el.click();
      else if (el.form) {
        const botao = [...el.form.elements].find((x) => x.type === "submit" || x.type === "image");
        if (botao && !botao.disabled) botao.click(); else if (!botao) el.form.requestSubmit();
      }
    } else if (key === "Tab") {
      const t = [...doc.querySelectorAll("a[href],button,input,select,textarea,summary,[tabindex],[contenteditable]")].filter((x) => x.tabIndex >= 0 && !x.disabled && x.getClientRects().length);
      const i = t.indexOf(el);
      (shift ? t.at(i < 0 ? -1 : i - 1) : t[(i + 1) % t.length])?.focus();
    } else if (ctrl && key.toLowerCase() === "a") { if (eTexto(el)) el.select(); else doc.execCommand("selectAll"); }
    else if (escreve && key === "Backspace") doc.execCommand("delete");
    else if (escreve && key === "Delete") doc.execCommand("forwardDelete");
    else if (escreve && letra && !ctrl) doc.execCommand("insertText", false, key);
    else if (key === " " && /^(BUTTON|INPUT|SUMMARY)$/.test(el.tagName)) el.click();
    else if (!escreve && !ctrl && el.tagName !== "SELECT") {
      const v = jan(el).innerHeight * 0.9, y = { ArrowDown: 60, ArrowUp: -60, PageDown: v, PageUp: -v, " ": shift ? -v : v, Home: -1e9, End: 1e9 }[key];
      if (y) rolarY(y);
    }
  }
  if (el.isConnected) el.dispatchEvent(new KeyboardEvent("keyup", o));
}

function rolarY(y) {
  const rola = (e) => e.scrollHeight > e.clientHeight + 4;
  let alvo = document.scrollingElement ?? document.documentElement;
  if (!rola(alvo)) {
    // Página que rola numa caixa do meio, e não a janela.
    let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    while (e && !(rola(e) && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
    alvo = e ?? alvo;
  }
  alvo.scrollBy({ top: y, behavior: "instant" });
}
const rolar = (para) => rolarY(para === "up" ? -600 : 600);
const voltar = () => history.back();
const mensagens = () => window[Symbol.for("koda.console")] ?? [];
