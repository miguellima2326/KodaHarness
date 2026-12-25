/**
 * Regras puras da publicação de versões (specs/021). Sem rede, git nem arquivos: testado direto no Node.
 * Formatos em specs/021-atualizacao-automatica/contracts/anuncio.md.
 */

const MAX_NOVIDADES = 10;
const PRIMEIRA_DEVEL = 1000;
const TAG_DEVEL = "devel-v";

/** "v0.3.0" → [0, 3, 0]. Só números: o .msi não aceita outra coisa. */
export function partes(versao) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(versao).trim());
  if (!m) throw new Error(`versão inválida: ${versao}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function comparar(a, b) {
  const [x, y] = [partes(a), partes(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Precisa ser maior que tudo o que já foi anunciado, senão o app nunca ofereceria a versão. */
function exigirMaior(versao, anteriores) {
  for (const a of anteriores.filter(Boolean)) {
    if (comparar(versao, a) <= 0)
      throw new Error(`a versão ${versao} não é maior que a ${a}, já publicada. O package.json da devel está atualizado?`);
  }
  return versao;
}

/** Devel: MAIOR.MENOR do package.json e correção a partir de 1001. */
export function versaoDevel({ base, execucao, ultimaDevel, ultimaEstavel }) {
  const [maior, menor] = partes(base);
  const correcao = PRIMEIRA_DEVEL + Number(execucao);
  if (!Number.isInteger(correcao) || correcao <= PRIMEIRA_DEVEL || correcao > 65535) throw new Error(`número de execução inválido: ${execucao}`);
  return exigirMaior(`${maior}.${menor}.${correcao}`, [ultimaDevel, ultimaEstavel]);
}

/** Estável: a própria tag, que precisa bater com o package.json. */
export function versaoEstavel({ base, tag, ultimaEstavel }) {
  const versao = partes(tag).join(".");
  if (comparar(versao, base) !== 0) throw new Error(`a tag ${tag} não bate com a versão ${base} do package.json`);
  if (partes(versao)[2] >= PRIMEIRA_DEVEL) throw new Error(`correção de versão estável vai até ${PRIMEIRA_DEVEL - 1}: ${versao}`);
  return exigirMaior(versao, [ultimaEstavel]);
}

/** Títulos dos commits viram lista. Os `docs:` não mudam o app. */
export function secaoDevel(versao, titulos) {
  const uteis = titulos.map((t) => t.trim()).filter((t) => t && !/^docs(\([^)]*\))?!?:/i.test(t));
  return `## ${versao}\n\n${(uteis.length ? uteis : ["Ajustes internos"]).map((t) => `- ${t}`).join("\n")}`;
}

/** docs/releases/vX.Y.Z.md: troca o título pelo padrão e desce os subtítulos um nível. */
export function secaoEstavel(versao, texto) {
  const corpo = texto.replace(/^\s*# .*\n?/, "").replace(/^(#{2,5}) /gm, "#$1 ").trim();
  return `## ${versao}\n\n${corpo}`;
}

const ehTituloDeVersao = /^(?=## \d+\.\d+\.\d+\s*$)/m;

/** Seção nova na frente das anteriores, sem repetir versão, até 10. */
export function juntarNovidades(nova, anteriores = "") {
  const vistas = new Set();
  return [nova, ...anteriores.split(ehTituloDeVersao)]
    .map((s) => s.trim())
    .filter((s) => {
      const v = /^## (\d+\.\d+\.\d+)/.exec(s)?.[1];
      if (!v || vistas.has(v)) return false;
      vistas.add(v);
      return true;
    })
    .slice(0, MAX_NOVIDADES)
    .join("\n\n");
}

/** `@nome` num release do GitHub avisa a pessoa com esse login: quebra a menção. */
export const semMencoes = (texto) => texto.replace(/@(?=[A-Za-z0-9])/g, "@\u200b");

/** Chave do anúncio para um instalador, ou null se o arquivo não serve para atualizar (ex.: .dmg). */
export function plataformaDe(arquivo) {
  if (/_amd64\.AppImage$/.test(arquivo)) return "linux-x86_64-appimage";
  if (/_amd64\.deb$/.test(arquivo)) return "linux-x86_64-deb";
  if (/\.x86_64\.rpm$/.test(arquivo)) return "linux-x86_64-rpm";
  if (/_x64-setup\.exe$/.test(arquivo)) return "windows-x86_64-nsis";
  if (/_x64_[A-Za-z-]+\.msi$/.test(arquivo)) return "windows-x86_64-msi";
  const mac = /_(aarch64|x86_64)\.app\.tar\.gz$/.exec(arquivo);
  return mac ? `darwin-${mac[1]}-app` : null;
}

/** `arquivos`: [{ nome, assinatura? }]. Plataforma que falhou fica de fora; sem nenhuma, não há anúncio. */
export function montarAnuncio({ versao, data, novidades, repo, tag, arquivos }) {
  const platforms = {};
  for (const { nome, assinatura } of arquivos) {
    const chave = plataformaDe(nome);
    if (!chave) continue;
    if (!nome.includes(versao)) throw new Error(`${nome} não é da versão ${versao}`);
    if (!assinatura?.trim()) throw new Error(`${nome} está sem assinatura`);
    if (platforms[chave]) throw new Error(`dois arquivos para ${chave}`);
    platforms[chave] = {
      url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(nome)}`,
      signature: assinatura.trim(),
    };
  }
  if (!Object.keys(platforms).length) throw new Error("nenhum instalador para anunciar");
  return { version: versao, pub_date: data, notes: novidades, platforms };
}

/** Tags do canal Devel além das 10 mais novas. Nunca devolve tag de outro tipo. */
export function tagsParaApagar(tags, manter = 10) {
  return tags
    .filter((t) => t.startsWith(TAG_DEVEL) && /^\d+\.\d+\.\d+$/.test(t.slice(TAG_DEVEL.length)))
    .sort((a, b) => comparar(b.slice(TAG_DEVEL.length), a.slice(TAG_DEVEL.length)))
    .slice(manter);
}
