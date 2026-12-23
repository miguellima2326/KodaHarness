// Várias ações seguidas do agente viram uma linha só na conversa. Puro e testado.
import type { Item } from "./types";

export type Acao = Extract<Item, { kind: "tool" }>;
export type Bloco = { tipo: "item"; item: Item; i: number } | { tipo: "grupo"; itens: Item[]; i: number };

/** Ações (e o raciocínio entre elas) em sequência; texto, mensagem ou pedido de permissão interrompem. */
export function agrupar(items: Item[]): Bloco[] {
  const out: Bloco[] = [];
  let trecho: { item: Item; i: number }[] = [];
  const fechar = () => {
    if (trecho.filter((t) => t.item.kind === "tool").length >= 2) out.push({ tipo: "grupo", itens: trecho.map((t) => t.item), i: trecho[0].i });
    else out.push(...trecho.map((t) => ({ tipo: "item" as const, ...t })));
    trecho = [];
  };
  items.forEach((item, i) => {
    if (item.kind === "tool" || item.kind === "thinking") trecho.push({ item, i });
    else { fechar(); out.push({ tipo: "item", item, i }); }
  });
  fechar();
  return out;
}

const EDITA = /edit|write|create_file|replace/i;
const LE = /^read|view_file/i;
const BUSCA = /grep|glob|search|find|list_dir/i;

const um = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

/** "3 comandos · 2 arquivos editados · 4 leituras" e quantas deram erro. */
export function resumoDasAcoes(itens: Item[]) {
  const acoes = itens.filter((i): i is Acao => i.kind === "tool");
  let comandos = 0, leituras = 0, buscas = 0, outras = 0, edicoes = 0;
  const arquivos = new Set<string>();
  for (const a of acoes) {
    const e = a.input ?? {};
    if (e.command || e.CommandLine || /bash|shell|run_command/i.test(a.name)) comandos++;
    else if (BUSCA.test(a.name)) buscas++;
    else if (LE.test(a.name)) leituras++;
    else if (EDITA.test(a.name) || a.patch) { edicoes++; const p = a.patch?.path ?? e.file_path ?? e.path ?? e.TargetFile; if (p) arquivos.add(String(p)); }
    else outras++;
  }
  const editados = arquivos.size || edicoes;
  const partes = [
    editados && um(editados, "arquivo editado", "arquivos editados"),
    comandos && um(comandos, "comando", "comandos"),
    leituras && um(leituras, "leitura", "leituras"),
    buscas && um(buscas, "busca", "buscas"),
    outras && um(outras, "outra", "outras"),
  ].filter(Boolean);
  return { total: acoes.length, erros: acoes.filter((a) => a.isError).length, texto: partes.join(" · ") };
}

/** A ação em andamento (ou a última), para a linha mostrar enquanto o agente trabalha. */
export function acaoAtual(itens: Item[]): Acao | undefined {
  const acoes = itens.filter((i): i is Acao => i.kind === "tool");
  return [...acoes].reverse().find((a) => a.result === undefined) ?? acoes[acoes.length - 1];
}
