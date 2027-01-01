import type { ComponentType } from "react";

export interface Option {
  id: string;
  label: string;
  hint?: string;
  icon?: ComponentType<{ size?: number }>;
  tone?: "danger";
}

export type EngineId = "claude" | "codex" | "agy" | "opencode";

export type Item =
  | { kind: "user"; text: string; mid?: string; /** Rótulo curto quando o texto é longo (passo do Spec Kit, specs/011). */ resumo?: string; anexos?: AnexoEnviado[] }
  | { kind: "text"; text: string }
  | { kind: "thinking"; text: string }
  | { kind: "compact"; text: string }
  | { kind: "tool"; id: string; name: string; input: any; result?: string; isError?: boolean; patch?: FilePatch }
  | { kind: "notice"; text: string; tone: "info" | "error" }
  | {
      kind: "permission";
      requestId: string;
      toolName: string;
      input: any;
      canAlways: boolean;
      raw?: any; // dados do protocolo para responder (sugestões / opções)
      resolved?: "allow" | "always" | "deny";
      /** Respondido fora da conversa (specs/010). */
      via?: "aviso" | "fila" | "telinha";
      /** Respostas dadas a uma pergunta com opções (specs/012). */
      respostas?: Record<string, string>;
    };

export interface AnexoEnviado { nome: string; tipo: "imagem" | "arquivo" | "pasta"; miniatura?: string }

/** Mensagem pronta esperando o agente terminar (specs/013, História 2). */
export interface NaFila {
  id: string;
  mostrado: string;
  enviado: string;
  resumo?: string;
  imagens: { mime: string; dados: string }[];
  anexos: AnexoEnviado[];
  /** Já está com o agente, que a lê na próxima pausa (specs/028). */
  entregue?: boolean;
  /** "Enviar agora": o agente foi interrompido por ela. */
  agora?: boolean;
}

export type Status = "idle" | "running" | "waiting";

export interface Session {
  localId: string;
  engine: EngineId;
  remoteId?: string; // id da sessão no próprio motor (para retomar)
  path?: string; // .jsonl do Claude
  cwd: string;
  title: string;
  branch?: string | null;
  updatedMs: number;
  items: Item[];
  streaming: string;
  thinkBuf: string;
  status: Status;
  live: boolean;
  loaded: boolean;
  /** Modelo ou modo mudou e o processo atual não sabe: reinicia antes da próxima mensagem. */
  reiniciar?: boolean;
  model: string;
  /** Effort do Claude (--effort). Vazio = padrão do Claude Code. */
  effort?: string;
  permissionMode: string;
  unread: boolean;
  fila?: NaFila[];
  /** O agente aceita mensagem no meio do trabalho e avisa quando a lê (specs/028). */
  filaAoVivo?: boolean;
  /** O turno acabou, mas o agente já tem outra mensagem para ler. */
  entreTurnos?: boolean;
  /** Próxima mensagem prevista pelo agente (specs/015). */
  sugestao?: string;
  /** Resumo de onde a conversa parou, para quem volta (specs/026). */
  recap?: string;
  /** O Koda pediu o resumo e ele ainda não chegou. */
  recapPedido?: boolean;
  /** `updatedMs` do turno que já teve resumo pedido. */
  recapDe?: number;
  /** Quanto dura o cache do agente, em ms (informado por ele). */
  cacheMs?: number;
  /** Criada agora e o agente ainda não subiu: já aparece em "Ativas". */
  nova?: boolean;
  /** Cor escolhida à mão (só na tela; ver sessoes-logic). */
  cor?: string;
  /** Quando o turno atual começou (para "não avisar tarefas rápidas"). */
  turnStartMs?: number;
  /** Tokens e custo informados pelo agente (specs/008). */
  gasto?: import("./gasto-logic").Gasto;
  /** Medida de tokens por segundo do turno em andamento (specs/027). */
  ritmo?: import("./ritmo-logic").Ritmo;
  /** Claude por assinatura (custo é o equivalente na API). */
  assinatura?: boolean;
  /** Issue do GitHub que originou a sessão (specs/009). */
  issue?: import("./issue-logic").IssueVinculada;
  /** Texto inicial da caixa de mensagem (ex.: a issue), até a primeira mensagem. */
  rascunho?: string;
  /** Preparação do worktree desta sessão (specs/006). */
  prep?: { estado: "copiando" | "rodando" | "ok" | "falhou"; comando?: string; copiados?: string[]; erro?: string; fila?: string[]; seguir?: boolean };
  dynModels?: Option[]; // opções que o motor informou ao iniciar (ACP)
  dynModes?: Option[];
  commands?: SlashCommand[];
}

export interface SlashCommand {
  name: string;
  description?: string;
  hint?: string;
}

export interface SessionMeta {
  id: string;
  engine: string;
  path: string;
  cwd: string;
  title: string;
  branch: string | null;
  updatedMs: number;
  sizeBytes: number;
}


export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[]; // cada linha começa com " ", "+" ou "-"
}

export interface FilePatch {
  path: string;
  kind: "create" | "update";
  hunks: Hunk[];
}
