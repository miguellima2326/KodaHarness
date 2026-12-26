// Aplica as cores escolhidas nesta janela e avisa as outras (specs/023). As contas ficam em tema-logic.ts.
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cores, variaveis, type Aparencia, type Cores, type Modo } from "./tema-logic";

let guardada: Aparencia;
let atuais: Cores;
let sistema: Modo = matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "escuro";
const ouvintes = new Set<() => void>();
export const coresAtuais = () => atuais;
export const modoAtual = () => modoDe(guardada);
const modoDe = (a: Aparencia): Modo => (a.tema === "sistema" ? sistema : a.tema);
/** Para o que não lê variável do CSS, como o terminal. */
export function aoMudarCores(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; }

function pintar(a: Aparencia) {
  const raiz = document.documentElement;
  const c = cores(a, modoDe(a));
  raiz.dataset.tema = modoDe(a);
  for (const [nome, valor] of Object.entries(variaveis(c))) raiz.style.setProperty(nome, valor);
  return c;
}

function repintar() {
  cancelAnimationFrame(quadro);
  atuais = pintar(guardada);
  ouvintes.forEach((f) => f());
}

/** Barra de título e controles do sistema. `null` devolve a janela ao tema do sistema. */
const temaDaJanela = (a: Aparencia) => (a.tema === "sistema" ? null : a.tema === "claro" ? "light" : "dark");

export function aplicar(a: Aparencia) {
  const mudou = guardada?.tema !== a.tema;
  guardada = a;
  localStorage.setItem("koda.tema", a.tema); // lido pelo index.html
  repintar();
  if (mudou) acertarJanela().catch(() => {});
}

async function acertarJanela() {
  const j = getCurrentWindow();
  await j.setTheme(temaDaJanela(guardada));
  if (guardada.tema === "sistema") oSistemaDiz(await j.theme());
}

function oSistemaDiz(t: "light" | "dark" | null) {
  const novo: Modo = t === "light" ? "claro" : "escuro";
  if (novo === sistema) return;
  sistema = novo;
  if (guardada.tema === "sistema") repintar();
}

getCurrentWindow().onThemeChanged(({ payload }) => {
  const fixo = temaDaJanela(guardada);
  if (!fixo) oSistemaDiz(payload);
  // No Linux, a troca do sistema passa por cima do tema fixado na janela.
  else if (payload !== fixo) getCurrentWindow().setTheme(fixo).catch(() => {});
}).catch(() => {});

let quadro = 0;
/** Mostra uma cor sem guardar: só nesta janela, e no máximo uma vez por quadro. */
export function previa(cor: string) {
  cancelAnimationFrame(quadro);
  quadro = requestAnimationFrame(() => pintar({ ...guardada, cor }));
}
export function fimDaPrevia() {
  cancelAnimationFrame(quadro);
  pintar(guardada);
}

/** Painel e bolha abertos mudam junto com a janela principal. */
export const avisarJanelas = (a: Aparencia) => { emit("aparencia", a).catch(() => {}); };
export const ouvirJanelas = () => { listen<Aparencia>("aparencia", (e) => aplicar(e.payload)).catch(() => {}); };
