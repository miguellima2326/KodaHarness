/**
 * Regras puras da atualização do Koda (specs/021, data-model.md). Sem imports de runtime (testado no Node).
 */
import type { Session } from "./types";

export type Canal = "estavel" | "devel";
export type Info = { versao: string; tipo: string; modo: "app" | "pagina" | "nao" };
export type Versao = { versao: string; notas: string; data?: string | null; pagina: string };

export type Fase = "parado" | "procurando" | "emdia" | "disponivel" | "baixando" | "esperando" | "confirmar" | "instalando" | "erro";

export type Estado = {
  fase: Fase;
  info?: Info;
  achada?: Versao;
  /** Versão que a pessoa deixou para depois: o aviso some até o Koda reabrir. */
  adiada?: string;
  baixado?: number;
  total?: number;
  /** O arquivo já está no disco. */
  pronto?: boolean;
  /** Terminais com comando rodando, para citar na confirmação. */
  terminais?: number;
  erro?: string;
};

export type Evento =
  | { t: "info"; info: Info }
  | { t: "procurar" }
  | { t: "achou"; versao: Versao | null; manual: boolean }
  | { t: "nao-procurou"; erro: string; manual: boolean }
  | { t: "depois" }
  | { t: "baixar" }
  | { t: "progresso"; baixado: number; total?: number | null }
  | { t: "baixou" }
  | { t: "esperar" }
  | { t: "confirmar"; terminais: number }
  | { t: "instalar" }
  | { t: "falhou"; erro: string }
  | { t: "cancelar" }
  | { t: "trocou-canal" };

/** Pode procurar sem atropelar um download ou uma instalação. */
export const podeProcurar = (f: Fase) => f === "parado" || f === "emdia" || f === "disponivel" || f === "erro";

export function reduzir(e: Estado, ev: Evento): Estado {
  const limpo: Estado = { fase: "parado", info: e.info, adiada: e.adiada };
  switch (ev.t) {
    case "info": return { ...e, info: ev.info };
    case "procurar": return podeProcurar(e.fase) ? { ...e, fase: "procurando", erro: undefined } : e;
    case "achou":
      if (e.fase !== "procurando") return e;
      if (!ev.versao) return { ...limpo, fase: "emdia" };
      // Procurar à mão mostra de novo o que estava adiado.
      return { ...limpo, fase: "disponivel", achada: ev.versao, adiada: ev.manual ? undefined : e.adiada };
    case "nao-procurou":
      if (e.fase !== "procurando") return e;
      // A verificação automática falha em silêncio e não esconde o que já tinha achado.
      if (!ev.manual) return e.achada ? { ...e, fase: "disponivel" } : limpo;
      return { ...e, fase: "erro", erro: ev.erro };
    case "depois": return e.achada && e.fase !== "instalando" ? { ...limpo, fase: "disponivel", achada: e.achada, adiada: e.achada.versao } : e;
    case "baixar": return e.achada && (e.fase === "disponivel" || e.fase === "erro") ? { ...e, fase: "baixando", baixado: 0, total: undefined, pronto: false, erro: undefined, adiada: undefined } : e;
    case "progresso": return e.fase === "baixando" ? { ...e, baixado: ev.baixado, total: ev.total ?? undefined } : e;
    case "baixou": return e.fase === "baixando" ? { ...e, pronto: true } : e;
    case "esperar": return e.pronto && e.fase !== "instalando" ? { ...e, fase: "esperando" } : e;
    case "confirmar": return e.pronto && e.fase !== "instalando" ? { ...e, fase: "confirmar", terminais: ev.terminais } : e;
    case "instalar": return e.pronto ? { ...e, fase: "instalando" } : e;
    case "falhou": return e.fase === "baixando" || e.fase === "instalando" ? { ...e, fase: "erro", erro: ev.erro, pronto: false } : e;
    case "cancelar": return e.achada && e.fase !== "instalando" ? { ...limpo, fase: "disponivel", achada: e.achada } : e;
    case "trocou-canal": return e.fase === "instalando" ? e : { ...limpo, adiada: undefined };
  }
}

/** Aviso na barra lateral: some só quando a pessoa deixou esta versão para depois. */
export const mostrarAviso = (e: Estado) => !!e.achada && e.fase !== "procurando" && !(e.fase === "disponivel" && e.adiada === e.achada.versao);

type Trabalho = Pick<Session, "status" | "fila" | "prep">;

/** Sessões que perderiam trabalho se o Koda reiniciasse agora (FR-004). */
export const ocupadas = (sessoes: Trabalho[]) =>
  sessoes.filter((s) => s.status !== "idle" || !!s.fila?.length || s.prep?.estado === "copiando" || s.prep?.estado === "rodando").length;

export const INTERVALO_MS = 4 * 60 * 60 * 1000;

/** Relógio da verificação automática. Data no futuro (relógio mexido) conta como vencida. */
export const horaDeProcurar = (ultima: number, agora: number) => agora - ultima >= INTERVALO_MS || ultima > agora;

function comparar(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Só as versões que a pessoa ainda não tem. */
export function novidadesDesde(notas: string, instalada: string): string {
  const secoes = notas.split(/^(?=## \d+\.\d+\.\d+\s*$)/m).map((s) => s.trim()).filter(Boolean);
  const novas = secoes.filter((s) => {
    const v = /^## (\d+\.\d+\.\d+)/.exec(s)?.[1];
    return !v || comparar(v, instalada) > 0;
  });
  return novas.join("\n\n");
}

export function porcentagem(e: Estado): number | null {
  return e.total ? Math.min(100, Math.round(((e.baixado ?? 0) / e.total) * 100)) : null;
}

/** Linha de situação em Configurações (História 4). */
export function textoDaVerificacao(e: Estado, ultima: number, agora = Date.now()): string {
  if (e.info?.tipo === "dev") return "Rodando em modo de desenvolvimento: não procura atualização.";
  if (e.info?.modo === "nao") return "Esta cópia foi compilada à mão e não se atualiza. Para receber atualizações, instale o AppImage.";
  switch (e.fase) {
    case "procurando": return "Procurando…";
    case "erro": return e.erro ?? "Não consegui procurar.";
    case "emdia": return "Você está na versão mais recente.";
    case "disponivel": return `A versão ${e.achada!.versao} está disponível. Veja o aviso na barra lateral.`;
    case "baixando": case "esperando": case "confirmar": case "instalando": return `Atualizando para a versão ${e.achada?.versao}.`;
  }
  if (!ultima || ultima > agora) return "Ainda não procurei atualização.";
  const min = Math.floor((agora - ultima) / 60000);
  const quando = min < 1 ? "agora" : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.floor(min / 60)} h` : `há ${Math.floor(min / 1440)} dia(s)`;
  return `Última verificação: ${quando}.`;
}
