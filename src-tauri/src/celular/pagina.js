"use strict";
// Tudo o que vem do PC entra como texto (textContent), nunca como HTML.
const $ = (id) => document.getElementById(id);
const tela = $("tela");
let aberta = null;      // id da sessão na tela
let ultimo = "";        // último estado desenhado
let escolhas = {};      // respostas marcadas, por pedido
let dados = {};         // último estado recebido
let filtro = "all";
let menu = null;        // "modelo", "comandos" ou nada
const rascunhos = {};
const abertos = new Set(JSON.parse(localStorage.getItem("koda.abertos") || "[]"));
const gruposDeAcoes = new Set();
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
    gaveta(true);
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

const SIMBOLO = {
  claude: "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  opencode: "M22 24H2V0h20zM17 4.8H7v14.4h10z",
  agy: "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",
};

function selo(motor, nome) {
  const s = el("span", "selo");
  s.title = nome;
  if (SIMBOLO[motor]) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("fill", "currentColor");
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", SIMBOLO[motor]);
    svg.append(p);
    s.append(svg);
  } else s.textContent = "</>";
  return s;
}
function haQuanto(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return Math.floor(s / 60) + "min";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  return Math.floor(s / 86400) + "d";
}

function gaveta(abrir) {
  $("gaveta").classList.toggle("aberta", abrir);
  $("fundo").hidden = !abrir;
}
function abrirSessao(id) {
  if (aberta) rascunhos[aberta] = $("texto").value;
  aberta = id;
  menu = null;
  ultimo = "";
  dados.conversa = null;
  $("texto").value = rascunhos[id] || "";
  $("rodape").hidden = true;
  crescer();
  gaveta(false);
  desenhar();
  atualizar();
}

function linha(x) {
  const b = botao("", () => abrirSessao(x.id), "linha" + (x.id === aberta ? " sel" : ""));
  const ponto = el("i", "ponto " + x.status);
  if (x.cor) ponto.style.background = x.cor;
  b.append(ponto, selo(x.motor, x.agente), el("span", "nome", x.titulo),
    el("small", x.status === "waiting" ? "espera" : "", x.status === "waiting" ? "esperando" : (x.worktree ? "⑂ " : "") + haQuanto(x.quando)));
  return b;
}

function desenharLista() {
  const l = dados.lista || {};
  const ativas = l.ativas || [], projetos = l.projetos || [];
  const q = $("busca").value.trim().toLowerCase();
  const passa = (x, projeto) => (filtro === "all" || x.motor === filtro) && (!q || x.titulo.toLowerCase().includes(q) || projeto.toLowerCase().includes(q));

  const motores = new Map([...ativas, ...projetos.flatMap((p) => p.sessoes)].map((x) => [x.motor, x.agente]));
  $("filtros").replaceChildren(...[["all", "Todos"], ...motores].map(([m, nome]) =>
    botao(nome.split(" ")[0], () => { filtro = m; desenharLista(); }, "chip" + (filtro === m ? " sel" : ""))));

  const nos = [];
  const vivas = ativas.filter((x) => passa(x, x.pasta));
  if (vivas.length) nos.push(el("div", "secao ativas", "Ativas"), ...vivas.map(linha));
  nos.push(el("div", "secao", "Projetos"));
  for (const p of projetos) {
    const sessoes = p.sessoes.filter((x) => passa(x, p.nome));
    if (!sessoes.length) continue;
    const aberto = !!q || abertos.has(p.chave) || sessoes.some((x) => x.id === aberta);
    const cabeca = botao("", () => {
      abertos.has(p.chave) ? abertos.delete(p.chave) : abertos.add(p.chave);
      localStorage.setItem("koda.abertos", JSON.stringify([...abertos]));
      desenharLista();
    }, "projeto");
    cabeca.append(el("small", "", aberto ? "▾" : "▸"), el("span", "", p.nome), el("small", "", (p.fixado ? "fixado · " : "") + sessoes.length));
    nos.push(cabeca);
    if (aberto) nos.push(...sessoes.map(linha));
  }
  if (l.antigas && !q) nos.push(el("p", "secao", l.antigas + " mais antigas só no PC"));
  $("lista").replaceChildren(...nos);
}

function acoes(itens, chave) {
  const d = el("details", "acoes");
  d.open = gruposDeAcoes.has(chave);
  d.ontoggle = () => (d.open ? gruposDeAcoes.add(chave) : gruposDeAcoes.delete(chave));
  d.append(el("summary", "", itens.length === 1 ? itens[0].texto : itens.length + " ações"));
  if (itens.length > 1) d.append(...itens.map((i) => el("div", "", i.texto)));
  return d;
}

function desenharConversa() {
  const conversa = dados.conversa;
  const s = conversa?.sessao;
  $("titulo").textContent = s?.titulo || "Koda";
  $("sub").textContent = s ? [s.agente, s.pasta].join(" · ") : "";
  if (!aberta) return tela.replaceChildren(el("p", "fraco", "Escolha uma sessão no menu ☰."));
  if (!conversa) return tela.replaceChildren(el("p", "fraco", "Carregando…"));
  const noFim = tela.scrollHeight - tela.scrollTop - tela.clientHeight < 90;
  const nos = [];
  if (s.bloqueada) nos.push(el("div", "fraco", "Sessão em modo Sem travas: aqui é só leitura e parar."));
  let grupo = [], n = 0;
  const fecha = () => { if (grupo.length) nos.push(acoes(grupo, aberta + ":" + n++)); grupo = []; };
  for (const i of conversa.itens) {
    if (i.tipo === "tool") { grupo.push(i); continue; }
    fecha();
    nos.push(i.tipo === "pedido" ? cartao(i, s.bloqueada) : mensagem(i));
  }
  fecha();
  if (s.status === "running") {
    const t = el("div", "trabalhando");
    const logo = el("img");
    logo.src = "/koda.svg";
    logo.width = logo.height = 18;
    t.append(logo, el("span", "", s.agente + " está trabalhando…"));
    nos.push(t);
  }
  for (const m of conversa.fila || []) {
    const item = el("div", "fila");
    item.append(el("small", "", "Na fila"), el("span", "", m.texto));
    if (!s.bloqueada) item.append(botao("Tirar", () => comando({ tipo: "tirar_fila", sessao: aberta, msg: m.id })));
    nos.push(item);
  }
  tela.replaceChildren(...nos);
  if (noFim) tela.scrollTop = tela.scrollHeight;
}

function desenharMenu() {
  const c = dados.conversa;
  const digitado = /^\/(\S*)$/.exec($("texto").value);
  let itens = [];
  if (c && menu === "modelo" && c.sessao.status === "idle")
    itens = c.modelos.map((m) => botao(m.label, async () => {
      menu = null;
      desenharMenu();
      await comando({ tipo: "modelo", sessao: aberta, valor: m.id });
      ultimo = "";
    }, m.id === c.modelo ? "marcada" : ""));
  else if (c && digitado)
    itens = c.comandos.filter((x) => x.nome.toLowerCase().includes(digitado[1].toLowerCase())).slice(0, 30).map((x) => {
      const b = botao("/" + x.nome, () => { $("texto").value = "/" + x.nome + " "; desenharCaixa(); $("texto").focus(); });
      b.append(el("small", "", x.descricao));
      return b;
    });
  $("opcoes").hidden = !itens.length;
  $("opcoes").replaceChildren(...itens);
}

function crescer() {
  const t = $("texto");
  t.style.height = "auto";
  t.style.height = t.scrollHeight + "px";
}

// A caixa não é recriada a cada atualização: o que está sendo digitado fica.
function desenharCaixa() {
  const c = dados.conversa;
  const s = c?.sessao;
  $("rodape").hidden = !s;
  if (!s) return;
  const ocupado = s.status !== "idle";
  const vazia = !$("texto").value.trim();
  $("texto").disabled = s.bloqueada;
  $("texto").placeholder = s.bloqueada ? "Sem travas: responda no PC" : ocupado ? s.agente + " está trabalhando… vai para a fila" : "Mensagem para " + s.agente;
  if ($("motor").title !== s.agente) $("motor").replaceWith(Object.assign(selo(s.motor, s.agente), { id: "motor" }));
  $("modelo").hidden = s.bloqueada || c.modelos.length < 2;
  $("modelo").disabled = ocupado;
  $("modelo").textContent = (c.modelos.find((m) => m.id === c.modelo)?.label || c.modelo) + " ▾";
  $("modo").textContent = c.modo;
  $("barra").hidden = s.bloqueada || !c.comandos.length;
  $("parar").hidden = !ocupado;
  $("enviar").hidden = s.bloqueada || (ocupado && vazia);
  $("enviar").disabled = vazia;
  $("sugestao").hidden = s.bloqueada || !c.sugestao || !vazia;
  $("sugestao").textContent = c.sugestao || "";
  desenharMenu();
  crescer();
}

function desenhar() {
  desenharLista();
  desenharConversa();
  desenharCaixa();
}

async function atualizar() {
  if (pareando) return;
  const pedida = aberta;
  try {
    const estado = await api("/api/estado" + (pedida ? "?s=" + encodeURIComponent(pedida) : ""));
    if (pedida !== aberta) return;
    if ($("aviso").textContent.startsWith("Sem conexão com")) aviso("");
    const novo = aberta + JSON.stringify(estado);
    // Não redesenha por cima de quem está digitando uma resposta num cartão.
    const respondendo = document.activeElement?.tagName === "INPUT" && tela.contains(document.activeElement);
    if (novo !== ultimo && !respondendo) {
      ultimo = novo;
      dados = estado;
      desenhar();
    }
  } catch (e) {
    if (e.status === 401) {
      ultimo = "";
      dados = {};
      gaveta(false);
      $("rodape").hidden = true;
      tela.replaceChildren(el("p", "", "Este aparelho não está pareado. No Koda, abra Configurações > Celular e leia o QR code."));
    } else aviso("Sem conexão com o Koda. Confira a rede e se o app está aberto.");
  }
}

async function enviar() {
  const t = $("texto").value.trim();
  if (!t || $("enviar").disabled) return;
  const sessao = aberta;
  $("enviar").disabled = true;
  if (await comando({ tipo: "enviar", sessao, texto: t })) {
    rascunhos[sessao] = "";
    if (sessao === aberta) $("texto").value = "";
  }
  desenharCaixa();
}

$("menu").onclick = () => gaveta(true);
$("fundo").onclick = () => gaveta(false);
$("busca").oninput = desenharLista;
$("texto").oninput = () => { menu = null; desenharCaixa(); };
$("enviar").onclick = enviar;
$("parar").onclick = () => comando({ tipo: "interromper", sessao: aberta });
$("modelo").onclick = () => { menu = menu === "modelo" ? null : "modelo"; desenharMenu(); };
$("barra").onclick = () => { menu = null; $("texto").value = "/"; desenharCaixa(); $("texto").focus(); };
$("sugestao").onclick = () => { $("texto").value = dados.conversa.sugestao; desenharCaixa(); $("texto").focus(); };

// A barra do navegador acompanha a cor do topo da página.
function pintarBarra() {
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim();
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", pintarBarra);
pintarBarra();

(async () => {
  const codigo = new URLSearchParams(location.hash.slice(1)).get("c");
  if (codigo) await parear(codigo);
  else gaveta(true);
  desenharConversa();
  for (;;) {
    await atualizar();
    await new Promise((r) => setTimeout(r, 1000));
  }
})();
