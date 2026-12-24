"use strict";
// Markdown do agente em uma árvore simples: ["tag", filhos, extra]. Nunca gera HTML;
// quem desenha usa createElement e textContent.

const MD_TRECHO = /(`[^`\n]+`)|(\*\*[^\n]+?\*\*)|(\*[^*\s\n](?:[^*\n]*[^*\s\n])?\*)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

function mdLinha(t) {
  const out = [];
  let fim = 0;
  for (const m of t.matchAll(MD_TRECHO)) {
    if (m.index > fim) out.push(t.slice(fim, m.index));
    if (m[1]) out.push(["code", [m[1].slice(1, -1)]]);
    else if (m[2]) out.push(["strong", mdLinha(m[2].slice(2, -2))]);
    else if (m[3]) out.push(["em", mdLinha(m[3].slice(1, -1))]);
    else out.push(["a", [m[4]], m[5]]);
    fim = m.index + m[0].length;
  }
  if (fim < t.length) out.push(t.slice(fim));
  return out;
}

const mdCelulas = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const MD_ITEM = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/;
const MD_TITULO = /^(#{1,6})\s+(.*)$/;

function mdBlocos(texto) {
  const linhas = String(texto).split("\n");
  const out = [];
  let i = 0;
  while (i < linhas.length) {
    const l = linhas[i];
    let m;
    if (l.trim().startsWith("```")) {
      const codigo = [];
      for (i++; i < linhas.length && !linhas[i].trim().startsWith("```"); i++) codigo.push(linhas[i]);
      i++;
      out.push(["pre", [codigo.join("\n")]]);
    } else if (!l.trim()) i++;
    else if ((m = MD_TITULO.exec(l))) { out.push(["h3", mdLinha(m[2])]); i++; }
    else if (l.trim().startsWith("|") && /^[\s|:-]+$/.test(linhas[i + 1] || "") && (linhas[i + 1] || "").includes("-")) {
      const linhasTabela = [["tr", mdCelulas(l).map((c) => ["th", mdLinha(c)])]];
      for (i += 2; i < linhas.length && linhas[i].trim().startsWith("|"); i++)
        linhasTabela.push(["tr", mdCelulas(linhas[i]).map((c) => ["td", mdLinha(c)])]);
      out.push(["table", linhasTabela]);
    } else if ((m = MD_ITEM.exec(l))) {
      const tag = m[1] ? "ul" : "ol";
      const itens = [];
      for (; i < linhas.length && (m = MD_ITEM.exec(linhas[i])) && (m[1] ? "ul" : "ol") === tag; i++) itens.push(["li", mdLinha(m[2])]);
      out.push([tag, itens, tag === "ol" ? parseInt(l, 10) : undefined]);
    } else {
      const par = [l];
      for (i++; i < linhas.length && linhas[i].trim() && !/^\s*(```|\|)/.test(linhas[i]) && !MD_ITEM.test(linhas[i]) && !MD_TITULO.test(linhas[i]); i++)
        par.push(linhas[i]);
      out.push(["p", mdLinha(par.join("\n"))]);
    }
  }
  return out;
}
