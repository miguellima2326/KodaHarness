/**
 * Lógica pura das máquinas remotas (specs/002-agentes-remotos-ssh/data-model.md).
 * Sem imports: os testes rodam direto no Node.
 */

export const PREFIXO = "ssh://";

/** `ssh://<id>/<caminho>` → { machineId, path }; pasta local → { path }. */
export function separar(pasta: string): { machineId?: string; path: string } {
  if (!pasta.startsWith(PREFIXO)) return { path: pasta };
  const resto = pasta.slice(PREFIXO.length);
  const i = resto.indexOf("/");
  if (i < 0) return { machineId: resto, path: "/" };
  return { machineId: resto.slice(0, i), path: resto.slice(i) };
}

export function juntar(machineId: string, path: string): string {
  return `${PREFIXO}${machineId}${path.startsWith("/") ? path : "/" + path}`;
}

export const ehRemota = (pasta: string) => pasta.startsWith(PREFIXO);

/** Caminho devolvido por um comando (ex.: raiz do git) ganha a máquina de `base`. */
export function rebasear(base: string, path: string): string {
  if (ehRemota(path)) return path;
  const { machineId } = separar(base);
  return machineId ? juntar(machineId, path) : path;
}

export type Sondagem = { os: string; home: string; path: string; bins: Record<string, string> };

/** Lê as linhas KODA_* do teste da máquina, ignorando o resto (o shell interativo pode imprimir coisas). */
export function lerTeste(stdout: string): Sondagem | null {
  const r: Sondagem = { os: "", home: "", path: "", bins: {} };
  let achou = false;
  for (const l of stdout.replace(/\r/g, "").split("\n")) {
    const m = /^KODA_(OS|HOME|PATH|BIN) ?(.*)$/.exec(l);
    if (!m) continue;
    achou = true;
    const v = m[2];
    if (m[1] === "OS") r.os = v.trim();
    else if (m[1] === "HOME") r.home = v;
    else if (m[1] === "PATH") r.path = v;
    else {
      const [nome, ...caminho] = v.split(" ");
      const c = caminho.join(" ").trim();
      if (nome && c) r.bins[nome] = c;
    }
  }
  return achou && r.os ? r : null;
}

export type TipoTeste =
  | "ok" | "chave-desconhecida" | "chave-mudou" | "sem-chave" | "nao-respondeu" | "nome-desconhecido" | "nao-suportado" | "erro";

/** Traduz a saída de erro do ssh (contrato: Mensagens do ssh traduzidas). */
export function tipoDoErro(stderr: string): { tipo: TipoTeste; mensagem: string } {
  const e = stderr;
  if (/REMOTE HOST IDENTIFICATION HAS CHANGED/i.test(e))
    return { tipo: "chave-mudou", mensagem: "A identidade desta máquina mudou desde a última conexão. Pode ser uma reinstalação ou alguém se passando por ela; por segurança, não conectei. Se você reinstalou o sistema lá, remova a chave antiga com: ssh-keygen -R <endereço>" };
  if (/Host key verification failed|host key is known|authenticity of host/i.test(e))
    return { tipo: "chave-desconhecida", mensagem: "Primeira conexão com esta máquina: confira a impressão digital antes de confiar." };
  if (/Could not resolve hostname|Name or service not known|nodename nor servname/i.test(e))
    return { tipo: "nome-desconhecido", mensagem: "Não encontrei esse endereço. Confira o nome ou o IP (ou o apelido no ~/.ssh/config)." };
  if (/timed out|No route to host|Connection refused|Network is unreachable|Connection reset/i.test(e))
    return { tipo: "nao-respondeu", mensagem: "A máquina não respondeu. Ela está ligada e na mesma rede (ou na VPN)? O IP pode ter mudado." };
  if (/Permission denied|Too many authentication failures/i.test(e))
    return { tipo: "sem-chave", mensagem: "A máquina recusou o acesso sem senha. Configure sua chave nela uma vez, no terminal: ssh-copy-id <endereço>" };
  const ultima = e.trim().split("\n").filter(Boolean).slice(-2).join(" ");
  return { tipo: "erro", mensagem: ultima || "Não consegui conectar." };
}

/** Endereço aceitável: `usuario@host`, `host`, `usuario@host:porta` ou apelido; sem espaços nem `-` no início. */
export function validarAlvo(alvo: string): string | null {
  const t = alvo.trim();
  if (!t) return "Informe o endereço (ex.: usuario@192.168.1.3 ou um apelido do ~/.ssh/config).";
  if (t.startsWith("-") || /\s/.test(t)) return "O endereço não pode ter espaços nem começar com “-”.";
  return null;
}

/** Nome do programa na máquina remota: o caminho local configurado não vale lá. */
export function programaRemoto(programa: string, bins: Record<string, string>): { programa: string; instalado: boolean } {
  const nome = programa.split(/[\\/]/).pop()!.replace(/\.(exe|cmd)$/i, "");
  return { programa: bins[nome] || nome, instalado: !!bins[nome] };
}
