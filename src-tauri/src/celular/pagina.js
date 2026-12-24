"use strict";
// Tudo o que vem do PC entra como texto (textContent), nunca como HTML.
const $ = (id) => document.getElementById(id);
const tela = $("tela");
let aberta = null;      // id da sessão na tela
let ultimo = "";        // último estado desenhado
let escolhas = {};      // respostas marcadas, por pedido
let pareando = false;

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
}
function botao(texto, ao, classe) {
  const b = el("button", classe, texto);
  b.type = "button";
  b.onclick = ao;
  return b;
}
function md(no) {
  if (typeof no === "string") return document.createTextNode(no);
  const [tag, filhos, extra] = no;
  const e = document.createElement(tag);
  if (tag === "a") { e.href = extra; e.target = "_blank"; e.rel = "noopener noreferrer"; }
  if (tag === "ol" && extra > 1) e.start = extra;
  e.append(...filhos.map(md));
  return e;
}
// Só a resposta do agente é formatada; o que a pessoa escreveu fica como foi digitado.
function mensagem(i) {
  if (i.tipo !== "text" && i.tipo !== "compact") return el("div", "msg " + i.tipo, i.texto);
  const d = el("div", "msg md " + i.tipo);
  d.append(...mdBlocos(i.texto).map(md));
  return d;
}
function barra(s, conversa) {
  const modelos = conversa?.modelos || [];
  $("barra").hidden = !s || s.bloqueada || modelos.length < 2;
  if ($("barra").hidden || s.status !== "idle") $("opcoes").hidden = true;
  if ($("barra").hidden) return;
  $("modelo").disabled = s.status !== "idle";
  $("modelo").textContent = "Modelo: " + (modelos.find((m) => m.id === conversa.modelo)?.label || conversa.modelo) + " ▾";
  $("opcoes").replaceChildren(...modelos.map((m) => botao(m.label, async () => {
    $("opcoes").hidden = true;
    await comando({ tipo: "modelo", sessao: aberta, valor: m.id });
    ultimo = "";
  }, m.id === conversa.modelo ? "marcada" : "")));
}
function aviso(t) {
  $("aviso").hidden = !t;
  $("aviso").textContent = t || "";
}

async function api(rota, corpo) {
  const r = await fetch(rota, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) } : { signal: AbortSignal.timeout(5000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || "Erro " + r.status), { status: r.status });
  return j;
}

async function comando(c) {
  try {
    await api("/api/comando", c);
    aviso("");
    return true;
  } catch (e) {
    aviso(e.status ? e.message : "Sem conexão: não dá para saber se chegou. Confira antes de repetir.");
    return false;
  }
}

async function parear(codigo) {
  pareando = true;
  history.replaceState(null, "", "/");
  try {
    const nome = /iPhone|iPad/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "Navegador";
    const p = await api("/api/parear", { codigo, nome });
    tela.replaceChildren(el("p", "", "Aceite este aparelho no PC. Confira se o número é o mesmo:"), el("div", "numero", p.numero));
    for (;;) {
      await new Promise((r) => setTimeout(r, 1500));
      if ((await api("/api/retirar", { pedido: p.pedido })).aceito) break;
    }
    pareando = false;
    ultimo = "";
  } catch (e) {
    tela.replaceChildren(el("p", "", e.message));
  }
}

function cartao(p, bloqueada) {
  const c = el("div", "pedido");
  c.append(el("strong", "", p.perguntas ? "O agente perguntou" : "Permitir " + p.ferramenta + "?"));
  if (p.resolvido) {
    c.append(el("div", "fraco", p.resolvido === "deny" ? "Negado" : "Respondido"));
    return c;
  }
  if (p.risco) c.append(el("div", "risco", "Atenção: " + p.risco));
  if (p.detalhe) c.append(el("pre", "", p.detalhe));
  const enviar = (escolha, respostas) => comando({ tipo: "responder", sessao: aberta, pedido: p.pedido, escolha, respostas });
  if (bloqueada) {
    c.append(el("div", "fraco", "Responda no PC."));
  } else if (p.perguntas) {
    const marcadas = (escolhas[p.pedido] ||= {});
    p.perguntas.forEach((q, i) => {
      c.append(el("div", "", q.question));
      const linha = el("div", "botoes");
      const outro = el("input");
      outro.placeholder = "Outra resposta";
      outro.value = marcadas[i]?.outro || "";
      for (const o of q.options) {
        const b = botao(o.label, () => {
          const m = (marcadas[i] ||= { sel: [] });
          if (!q.multiSelect) { m.sel = [o.label]; m.outro = ""; outro.value = ""; }
          else m.sel = m.sel.includes(o.label) ? m.sel.filter((x) => x !== o.label) : [...m.sel, o.label];
          for (const x of linha.children) x.classList.toggle("marcada", m.sel.includes(x.textContent));
        }, marcadas[i]?.sel.includes(o.label) ? "marcada" : "");
        linha.append(b);
      }
      outro.oninput = () => {
        const m = (marcadas[i] ||= { sel: [] });
        m.outro = outro.value;
        if (!q.multiSelect) { m.sel = []; for (const x of linha.children) x.classList.remove("marcada"); }
      };
      c.append(linha, outro);
    });
    const fim = el("div", "botoes");
    fim.append(botao("Responder", () => {
      const respostas = {};
      p.perguntas.forEach((q, i) => {
        const m = marcadas[i];
        const t = m ? [...m.sel, ...(m.outro?.trim() ? [m.outro.trim()] : [])].join(", ") : "";
        if (t) respostas[q.question] = t;
      });
      if (Object.keys(respostas).length < p.perguntas.length) return aviso("Responda todas as perguntas.");
      enviar("allow", respostas);
    }, "forte"), botao("Não responder", () => enviar("deny")));
    c.append(fim);
  } else {
    const linha = el("div", "botoes");
    if (p.cortado) c.append(el("div", "risco", "Grande demais para ver inteiro aqui: aprove no PC."));
    else linha.append(botao("Permitir uma vez", () => { if (!p.risco || confirm("Este pedido é arriscado. Permitir mesmo assim?")) enviar("allow"); }, "forte"));
    linha.append(botao("Negar", () => enviar("deny")));
    c.append(linha);
  }
  return c;
}

function desenhar(estado) {
  const lista = estado.lista || [];
  const s = aberta && lista.find((x) => x.id === aberta);
  $("voltar").hidden = !aberta;
  $("titulo").textContent = aberta ? s?.titulo || "Sessão" : "Koda";
  $("parar").hidden = !s || s.status === "idle";
  $("envio").hidden = !s || s.bloqueada;
  barra(s, estado.conversa);
  if (!aberta) {
    tela.replaceChildren(...lista.map((x) => {
      const b = botao("", () => { aberta = x.id; ultimo = ""; atualizar(); }, "sessao" + (x.status === "waiting" ? " esperando" : ""));
      b.append(el("div", "", x.titulo), el("small", "", [x.agente, x.pasta, x.status === "waiting" ? "esperando você" : x.status === "running" ? "trabalhando" : ""].filter(Boolean).join(" · ")));
      return b;
    }));
    if (!lista.length) tela.append(el("p", "fraco", "Nenhuma sessão."));
    return;
  }
  const noFim = tela.scrollHeight - tela.scrollTop - tela.clientHeight < 80;
  const conversa = estado.conversa;
  const nos = [];
  if (s?.bloqueada) nos.push(el("div", "fraco", "Sessão em modo Sem travas: aqui é só leitura e parar."));
  if (!conversa) nos.push(el("p", "fraco", "Carregando…"));
  for (const i of conversa?.itens || []) nos.push(i.tipo === "pedido" ? cartao(i, s?.bloqueada) : mensagem(i));
  if (s?.status === "running") nos.push(el("div", "fraco", "Trabalhando…"));
  for (const m of conversa?.fila || []) {
    const item = el("div", "fila");
    item.append(el("small", "", "Na fila"), el("span", "", m.texto));
    if (!s?.bloqueada) item.append(botao("Tirar", () => comando({ tipo: "tirar_fila", sessao: aberta, msg: m.id })));
    nos.push(item);
  }
  tela.replaceChildren(...nos);
  if (noFim) tela.scrollTop = tela.scrollHeight;
}

async function atualizar() {
  if (pareando) return;
  try {
    const estado = await api("/api/estado" + (aberta ? "?s=" + encodeURIComponent(aberta) : ""));
    if ($("aviso").textContent.startsWith("Sem conexão com")) aviso("");
    const novo = aberta + JSON.stringify(estado);
    // Não redesenha por cima de quem está digitando uma resposta.
    if (novo !== ultimo && !tela.contains(document.activeElement && document.activeElement.tagName === "INPUT" ? document.activeElement : null)) {
      ultimo = novo;
      desenhar(estado);
    }
  } catch (e) {
    if (e.status === 401) {
      ultimo = "";
      $("envio").hidden = $("barra").hidden = $("parar").hidden = $("voltar").hidden = true;
      tela.replaceChildren(el("p", "", "Este aparelho não está pareado. No Koda, abra Configurações > Celular e leia o QR code."));
    } else aviso("Sem conexão com o Koda. Confira a VPN e se o app está aberto.");
  }
}

$("voltar").onclick = () => { $("opcoes").hidden = true; aberta = null; ultimo = ""; aviso(""); atualizar(); };
$("modelo").onclick = () => { $("opcoes").hidden = !$("opcoes").hidden; };
$("parar").onclick = () => comando({ tipo: "interromper", sessao: aberta });
$("envio").onsubmit = async (e) => {
  e.preventDefault();
  const t = $("texto").value.trim();
  const botaoEnviar = e.submitter;
  if (!t || botaoEnviar.disabled) return;
  botaoEnviar.disabled = true;
  if (await comando({ tipo: "enviar", sessao: aberta, texto: t })) $("texto").value = "";
  botaoEnviar.disabled = false;
};

(async () => {
  const codigo = new URLSearchParams(location.hash.slice(1)).get("c");
  if (codigo) await parear(codigo);
  for (;;) {
    await atualizar();
    await new Promise((r) => setTimeout(r, 1000));
  }
})();
