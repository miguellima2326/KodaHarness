/**
 * Atualização do Koda (specs/021): procura, baixa, espera os agentes e reinicia.
 * Regras em atualizacao-logic.ts; download, assinatura e troca do app em src-tauri/src/atualizacao.rs.
 */
import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { abrirFora } from "./abrir";
import { avisar } from "./notify";
import { prefsDe } from "./notify-logic";
import { getSettings, updateSettings } from "./settings";
import { horaDeProcurar, ocupadas, podeProcurar, reduzir, type Canal, type Estado, type Evento, type Info, type Versao } from "./atualizacao-logic";
import type { Session } from "./types";

const ULTIMA = "koda.atualizacao.ultima";
let estado: Estado = { fase: "parado" };
let trabalhando = 0;
/** Muda ao cancelar ou trocar de canal: respostas de antes disso não valem mais. */
let vez = 0;
const ouvintes = new Set<() => void>();

function mandar(ev: Evento) {
  const n = reduzir(estado, ev);
  if (n === estado) return;
  estado = n;
  ouvintes.forEach((f) => f());
}

export function useAtualizacao(): Estado {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => estado);
}

export const ultimaVerificacao = () => Number(localStorage.getItem(ULTIMA)) || 0;
const canalAtual = (): Canal => (getSettings().atualizacao?.canal === "devel" ? "devel" : "estavel");

export async function procurar(manual: boolean) {
  if (!podeProcurar(estado.fase) || !estado.info || estado.info.modo === "nao") return;
  const minha = vez;
  mandar({ t: "procurar" });
  try {
    const versao = await invoke<Versao | null>("atualizacao_procurar", { canal: canalAtual() });
    if (minha !== vez) return;
    localStorage.setItem(ULTIMA, String(Date.now()));
    mandar({ t: "achou", versao, manual });
  } catch (e) {
    if (minha === vez) mandar({ t: "nao-procurou", erro: String(e), manual });
  }
}

/** Botão Atualizar (ou Abrir página, nas instalações que não se trocam sozinhas). */
export async function atualizar() {
  if (!estado.achada) return;
  if (estado.info?.modo !== "app") {
    abrirFora(estado.achada.pagina).catch(() => {});
    return;
  }
  const minha = vez;
  mandar({ t: "baixar" });
  if (estado.fase !== "baixando") return;
  try {
    await invoke("atualizacao_baixar");
    if (minha !== vez) return;
    mandar({ t: "baixou" });
    await seguir(false);
  } catch (e) {
    if (minha === vez) mandar({ t: "falhou", erro: String(e) });
  }
}

/** Com o arquivo pronto: espera os agentes, pede confirmação se preciso e instala. */
async function seguir(confirmado: boolean) {
  const minha = vez;
  if (trabalhando) return mandar({ t: "esperar" });
  if (!confirmado) {
    const terminais = await invoke<number>("terminais_ocupados").catch(() => 0);
    if (minha !== vez) return;
    // Um agente pode ter começado enquanto a resposta vinha.
    if (trabalhando) return mandar({ t: "esperar" });
    if (terminais || estado.fase === "esperando") return mandar({ t: "confirmar", terminais });
  }
  mandar({ t: "instalar" });
  // Só volta se der erro: dando certo, o app fecha e reabre.
  await invoke("atualizacao_instalar").catch((e) => mandar({ t: "falhou", erro: String(e) }));
}

export async function reiniciar() {
  if (estado.fase !== "confirmar") return;
  const minha = vez;
  // Comando iniciado no terminal depois da pergunta: pergunta de novo, citando ele.
  const terminais = await invoke<number>("terminais_ocupados").catch(() => 0);
  if (minha !== vez || (estado.fase as string) !== "confirmar") return;
  if (terminais > (estado.terminais ?? 0)) return mandar({ t: "confirmar", terminais });
  await seguir(true);
}

export function cancelar() {
  vez++;
  invoke("atualizacao_cancelar").catch(() => {});
  mandar({ t: "cancelar" });
}

export function depois() {
  if (estado.fase !== "disponivel") cancelar();
  mandar({ t: "depois" });
}

export function trocarCanal(canal: Canal) {
  if (canal === canalAtual() || estado.fase === "instalando") return;
  vez++;
  updateSettings((x) => ({ ...x, atualizacao: { ...(x.atualizacao ?? {}), canal } }));
  invoke("atualizacao_cancelar").catch(() => {});
  mandar({ t: "trocou-canal" });
  procurar(true);
}

/** O App chama sempre que uma sessão muda. */
export function sessoesMudaram(sessoes: Session[]) {
  const antes = trabalhando;
  trabalhando = ocupadas(sessoes);
  if (trabalhando && estado.fase === "confirmar") return mandar({ t: "esperar" });
  if (antes && !trabalhando && estado.fase === "esperando") {
    // Folga curta: a próxima mensagem da fila sai logo depois do fim do turno.
    setTimeout(async () => {
      if (trabalhando || estado.fase !== "esperando") return;
      await seguir(false);
      if ((estado.fase as string) === "confirmar") avisarPronto();
    }, 1500);
  }
}

function avisarPronto() {
  const { notifications, notify } = getSettings();
  const p = prefsDe(notifications, notify);
  if (!p.ligado || (!document.hidden && document.hasFocus())) return;
  avisar({ tipo: "done", localId: "atualizacao", titulo: "Koda — pronto para atualizar", corpo: "Os agentes terminaram. Abra o Koda para reiniciar na versão nova." }, () => p.sound);
}

/** Procura ao abrir e a cada 4 horas. Devolve como parar. */
export function iniciarAtualizacao(): () => void {
  const automatica = () => getSettings().atualizacao?.automatica !== false;
  const progresso = listen<{ baixado: number; total?: number | null }>("atualizacao-progresso", ({ payload }) => mandar({ t: "progresso", ...payload }));
  // Depois que a tela já abriu, para não atrasar nada.
  const abrir = setTimeout(async () => {
    const info = await invoke<Info>("atualizacao_info").catch(() => null);
    if (!info) return;
    mandar({ t: "info", info });
    if (automatica()) procurar(false);
  }, 3000);
  // Confere o relógio de tempos em tempos: um intervalo de 4 h não conta o tempo com o PC suspenso.
  const relogio = setInterval(() => { if (automatica() && horaDeProcurar(ultimaVerificacao(), Date.now())) procurar(false); }, 10 * 60 * 1000);
  return () => { clearTimeout(abrir); clearInterval(relogio); progresso.then((f) => f()).catch(() => {}); };
}
