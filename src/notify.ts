/**
 * Avisos do sistema: fila contra rajadas, clique que abre a sessão, som e número no ícone.
 * Regras puras em notify-logic.ts; ver specs/004-notificacoes-melhores.
 */
import { invoke } from "@tauri-apps/api/core";
import { isPermissionGranted, onAction, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { listen } from "@tauri-apps/api/event";
import { agrupar, esperaVoce, type Aviso } from "./notify-logic";

let fila: Aviso[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 1;
const destino = new Map<number, string>();
let somLigado = () => true;

/** Os avisos podem aparecer? Pede a permissão na primeira vez. */
export async function permitido(): Promise<boolean> {
  try {
    if (await isPermissionGranted()) return true;
    return (await requestPermission()) === "granted";
  } catch {
    return false;
  }
}

function mostrar(a: Aviso) {
  const id = seq++;
  destino.set(id, a.localId);
  if (destino.size > 200) destino.delete(destino.keys().next().value!);
  const comum = () => sendNotification({ id, title: a.titulo, body: a.corpo, extra: { localId: a.localId } });
  if (!a.pedido) return comum();
  // Pedido de permissão: aviso com botões; sem suporte, o aviso comum (specs/010, FR-006).
  invoke<boolean>("aviso_com_botoes", { titulo: a.titulo, corpo: a.corpo, botoes: a.pedido.botoes, chave: a.pedido.chave })
    .then((ok) => { if (!ok) comum(); })
    .catch(() => comum());
}

/** Botões dos avisos de pedido (specs/010): devolve a chave do pedido e o botão. */
export function ouvirAcoes(f: (chave: string, acao: string) => void): () => void {
  let un: (() => void) | null = null;
  let cancelado = false;
  listen<{ chave: string; acao: string }>("aviso-acao", (e) => f(e.payload.chave, e.payload.acao))
    .then((u) => { if (cancelado) u(); else un = u; })
    .catch(() => {});
  return () => { cancelado = true; un?.(); };
}

async function esvaziar() {
  timer = null;
  const lote = agrupar(fila);
  fila = [];
  if (!lote.length) return;
  if (somLigado()) tocar(lote.some((a) => esperaVoce(a.tipo)) ? "espera" : "pronto");
  if (!(await permitido())) return;
  for (const a of lote) mostrar(a);
}

/** Enfileira um aviso; em 1,5 s sai sozinho ou junto com os outros da rajada (FR-009). */
export function avisar(a: Aviso, som: () => boolean) {
  somLigado = som;
  fila.push(a);
  if (!timer) timer = setTimeout(esvaziar, 1500);
}

/** Clique no aviso: traz o Koda para frente e abre a sessão (FR-006). */
export function ouvirCliques(abrir: (localId: string) => void): () => void {
  let un: (() => void) | null = null;
  let cancelado = false;
  onAction((ev) => {
    const n: any = ev.notification;
    const localId = (n?.extra?.localId as string | undefined) ?? destino.get(Number(n?.id));
    invoke("focus_main").catch(() => {});
    if (localId) abrir(localId);
  })
    .then((l) => { if (cancelado) l.unregister(); else un = () => l.unregister(); })
    .catch(() => {});
  return () => { cancelado = true; un?.(); };
}

/** Número de sessões esperando: ícone da barra de tarefas e título da janela (FR-011). */
let ultimoNumero = -1;
export function mostrarNumero(n: number) {
  if (n === ultimoNumero) return;
  ultimoNumero = n;
  invoke("set_badge", { count: n }).catch(() => {});
}

/* ---------------- som (Web Audio, sem arquivo) ---------------- */

let ctx: AudioContext | null = null;

/** "espera": dois tons subindo (permissão/pergunta); "pronto": um tom curto. */
export function tocar(tipo: "espera" | "pronto") {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const notas = tipo === "espera" ? [[660, 0], [880, 0.14]] : [[784, 0]];
    for (const [f, t0] of notas) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + t0;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.35);
    }
  } catch {
    /* sem áudio: segue só com o aviso */
  }
}

/** "Testar aviso" (FR-010): mostra um exemplo e diz se o sistema bloqueou. */
export async function testarAviso(som: boolean): Promise<boolean> {
  if (som) tocar("espera");
  if (!(await permitido())) return false;
  sendNotification({ title: "Claude · meu-projeto — esperando você", body: "Quer rodar `pnpm test` (isto é só um teste do Koda)" });
  return true;
}
