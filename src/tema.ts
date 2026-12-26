// Aplica as cores escolhidas nesta janela e avisa as outras (specs/023). As contas ficam em tema-logic.ts.
import { emit, listen } from "@tauri-apps/api/event";
import { cores, variaveis, type Aparencia, type Cores } from "./tema-logic";

let atuais: Cores;
const ouvintes = new Set<() => void>();
export const coresAtuais = () => atuais;
/** Para o que não lê variável do CSS, como o terminal. */
export function aoMudarCores(f: () => void) { ouvintes.add(f); }

function pintar(c: Cores) {
  for (const [nome, valor] of Object.entries(variaveis(c))) document.documentElement.style.setProperty(nome, valor);
}

export function aplicar(a: Aparencia) {
  cancelAnimationFrame(quadro);
  atuais = cores(a);
  pintar(atuais);
  ouvintes.forEach((f) => f());
}

let quadro = 0;
/** Mostra uma cor sem guardar: só nesta janela, e no máximo uma vez por quadro. */
export function previa(a: Aparencia) {
  cancelAnimationFrame(quadro);
  quadro = requestAnimationFrame(() => pintar(cores(a)));
}
export function fimDaPrevia() {
  cancelAnimationFrame(quadro);
  pintar(atuais);
}

/** Painel e bolha abertos mudam junto com a janela principal. */
export const avisarJanelas = (a: Aparencia) => { emit("aparencia", a).catch(() => {}); };
export const ouvirJanelas = () => { listen<Aparencia>("aparencia", (e) => aplicar(e.payload)).catch(() => {}); };
