#!/usr/bin/env node
/**
 * Passos da esteira `publicar.yml` (specs/021). Regras em publicar-logic.mjs.
 *
 *   publicar.mjs versao            calcula canal, versão e novidades (grava publicacao/)
 *   publicar.mjs anunciar <pasta>  cria o release com os instaladores e, por último, o JSON do canal
 *   publicar.mjs limpar            apaga os releases antigos do canal Devel
 *
 * Usa `git` e `gh`, sempre com argumentos separados: título de commit nunca passa por um shell.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  comparar, juntarNovidades, montarAnuncio, plataformaDe, secaoDevel, secaoEstavel, semMencoes, tagsParaApagar,
  versaoDevel, versaoEstavel,
} from "./publicar-logic.mjs";

const PASTA = "publicacao";
const CANAL_DEVEL = "canal-devel";
const env = (n) => process.env[n] || (() => { throw new Error(`falta a variável ${n}`); })();

const rodar = (programa, args) =>
  execFileSync(programa, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

/** Como `rodar`, mas devolve null se o release não existe. Qualquer outro erro para a esteira. */
function seExistir(args) {
  try {
    return rodar("gh", args);
  } catch (e) {
    if (/release not found/i.test(String(e.stderr))) return null;
    throw e;
  }
}

function anuncioDevel() {
  const r = seExistir(["release", "view", CANAL_DEVEL, "--json", "assets"]);
  if (!r || !JSON.parse(r).assets.some((a) => a.name === "devel.json")) return null;
  return JSON.parse(rodar("gh", ["release", "download", CANAL_DEVEL, "-p", "devel.json", "-O", "-"]));
}

function ultimaEstavel() {
  // Sem tag, o `gh` devolve o "latest": ignora rascunho e pré-lançamento.
  const r = seExistir(["release", "view", "--json", "tagName"]);
  return r ? JSON.parse(r).tagName : null;
}

function versao() {
  const base = JSON.parse(readFileSync("package.json", "utf8")).version;
  const estavel = process.env.GITHUB_REF_TYPE === "tag";
  const ultima = ultimaEstavel();
  let v, tag, novidades;
  if (estavel) {
    tag = env("GITHUB_REF_NAME");
    v = versaoEstavel({ base, tag, ultimaEstavel: ultima });
    if (!existsSync(`docs/releases/v${v}.md`)) throw new Error(`falta docs/releases/v${v}.md com as novidades`);
    novidades = readdirSync("docs/releases")
      .map((f) => /^v(\d+\.\d+\.\d+)\.md$/.exec(f)?.[1])
      .filter((x) => x && comparar(x, v) <= 0)
      .sort(comparar)
      .reduce((ant, x) => juntarNovidades(secaoEstavel(x, readFileSync(`docs/releases/v${x}.md`, "utf8")), ant), "");
  } else {
    const atual = anuncioDevel();
    v = versaoDevel({ base, execucao: env("GITHUB_RUN_NUMBER"), ultimaDevel: atual?.version, ultimaEstavel: ultima });
    tag = `devel-v${v}`;
    const desde = atual ? `devel-v${atual.version}` : ultima;
    const titulos = rodar("git", ["log", "--no-merges", "--format=%s", desde ? `${desde}..HEAD` : "HEAD", "--"]).split("\n");
    novidades = juntarNovidades(secaoDevel(v, titulos), atual?.notes);
  }
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(join(PASTA, "info.json"), JSON.stringify({ versao: v, tag, estavel, novidades }, null, 2));
  // Vai para `tauri build --config`: os arquivos do repositório não mudam.
  writeFileSync(join(PASTA, "tauri.json"), JSON.stringify({ version: v }));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `versao=${v}\nestavel=${estavel}\n`);
  console.log(`${estavel ? "Estável" : "Devel"} ${v}\n\n${novidades}`);
}

/** Refazer a etapa não pode falhar porque o release já existe. */
function release(tag, criar, arquivos) {
  if (seExistir(["release", "view", tag, "--json", "tagName"])) {
    if (arquivos.length) rodar("gh", ["release", "upload", tag, "--clobber", ...arquivos]);
    return false;
  }
  rodar("gh", ["release", "create", tag, ...criar, ...arquivos]);
  return true;
}

function anunciar(pasta) {
  if (!pasta) throw new Error("uso: publicar.mjs anunciar <pasta>");
  const { versao: v, tag, estavel, novidades } = JSON.parse(readFileSync(join(PASTA, "info.json"), "utf8"));
  const nomes = readdirSync(pasta).sort();
  const instaladores = nomes.filter((n) => !n.endsWith(".sig"));
  const anuncio = montarAnuncio({
    versao: v, tag, novidades, repo: env("GITHUB_REPOSITORY"), data: new Date().toISOString(),
    arquivos: instaladores.map((nome) => ({
      nome,
      assinatura: plataformaDe(nome) && nomes.includes(`${nome}.sig`) ? readFileSync(join(pasta, `${nome}.sig`), "utf8") : undefined,
    })),
  });
  const json = join(PASTA, estavel ? "latest.json" : "devel.json");
  writeFileSync(json, JSON.stringify(anuncio, null, 2));
  const texto = join(PASTA, "texto.md");
  // Na página do release, só a versão dela; o histórico fica no JSON.
  writeFileSync(texto, semMencoes(novidades.split(/^(?=## \d+\.\d+\.\d+\s*$)/m).filter((s) => s.trim())[0].replace(/^## .*\n+/, "")));
  const caminhos = nomes.map((n) => join(pasta, n));

  if (estavel) {
    release(tag, ["--verify-tag", "--draft", "--title", `Koda ${tag}`, "--notes-file", texto], caminhos);
    rodar("gh", ["release", "upload", tag, "--clobber", json]);
    console.log(`Rascunho ${tag} pronto. Os apps só veem a versão depois que ele for publicado.`);
  } else {
    const alvo = ["--target", env("GITHUB_SHA"), "--prerelease"];
    release(tag, [...alvo, "--title", `Koda ${v} (Devel)`, "--notes-file", texto], caminhos);
    // Uma tentativa interrompida pode ter ficado como rascunho.
    rodar("gh", ["release", "edit", tag, "--draft=false", "--prerelease"]);
    release(CANAL_DEVEL, [...alvo, "--title", "Canal Devel", "--notes", "Arquivo que o Koda consulta para achar versões do canal Devel. Não apagar."], []);
    rodar("gh", ["release", "upload", CANAL_DEVEL, "--clobber", json]);
    console.log(`Devel ${v} anunciada: ${Object.keys(anuncio.platforms).join(", ")}`);
  }
}

function limpar() {
  const tags = JSON.parse(rodar("gh", ["release", "list", "--limit", "200", "--json", "tagName"])).map((r) => r.tagName);
  for (const t of tagsParaApagar(tags)) {
    rodar("gh", ["release", "delete", t, "--cleanup-tag", "--yes"]);
    console.log(`apagado: ${t}`);
  }
}

try {
  const [passo, arg] = process.argv.slice(2);
  if (passo === "versao") versao();
  else if (passo === "anunciar") anunciar(arg);
  else if (passo === "limpar") limpar();
  else throw new Error("uso: publicar.mjs versao | anunciar <pasta> | limpar");
} catch (e) {
  console.error(`ERRO: ${e.message}${e.stderr ? `\n${e.stderr}` : ""}`);
  process.exit(1);
}
