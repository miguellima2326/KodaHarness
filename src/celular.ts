// Ponte entre o app e a página do celular (specs/017). Parado enquanto o acesso está desligado.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { conversaDoCelular, linhaDoCelular, listaDoCelular, semTravas, validar, type Comando, type SessaoCel } from "./celular-logic";
import { listarComparacoes } from "./comparar";
import { getSettings } from "./settings";
import { adapterOf, modelOptions, modeOptions } from "./engines";
import { remoteDe } from "./remote";
import { aoMudarCores, aparenciaAtual, variaveisDoTom } from "./tema";
import { cores, coresDoCelular, tomDe, type Modo } from "./tema-logic";
import type { Session } from "./types";

export type EstadoCelular = {
  redes: { nome: string; ip: string; vpn: boolean }[];
  escolhido: string | null;
  endereco: string | null;
  aviso: string | null;
  aparelhos: { id: string; nome: string; criado: number; conectado: boolean }[];
  registro: { quando: number; aparelho: string; acao: string }[];
  pedidos: { id: string; nome: string; numero: string }[];
  olhando: string[];
};

let estado: EstadoCelular | null = null;
let texto = "";
const ouvintes = new Set<() => void>();

export async function lerCelular() {
  const novo = await invoke<EstadoCelular>("celular_estado");
  const t = JSON.stringify(novo);
  if (t !== texto) { texto = t; estado = novo; ouvintes.forEach((f) => f()); }
  return novo;
}

export const useCelular = () =>
  useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => estado);

const pastaDe = (cwd: string) => { try { return remoteDe(cwd).path; } catch { return cwd; } };
const bloqueada = (s: Session) => semTravas(s.permissionMode, modeOptions(s));
const extras = { agente: (s: SessaoCel) => adapterOf((s as Session).engine).label, bloqueada: (s: SessaoCel) => bloqueada(s as Session) };

/** O que a página mostra de uma sessão aberta. */
function detalhe(s: Session) {
  const modo = modeOptions(s).find((m) => m.id === s.permissionMode)?.label ?? s.permissionMode;
  return { ...conversaDoCelular(s, pastaDe(s.cwd), modelOptions(s)), sessao: linhaDoCelular(s, extras), modo };
}

function lista(sessoes: Session[]) {
  const sb = getSettings().sidebar ?? {};
  const emComparacao = new Set(listarComparacoes().flatMap((c) => c.participantes.map((p) => p.cwd).filter(Boolean)));
  return listaDoCelular(sessoes.filter((s) => !emComparacao.has(s.cwd)), {
    agora: Date.now(), dias: sb.dias ?? 7, fixados: sb.fixados ?? [], escondidos: sb.escondidos ?? [], projetos: sb.projetos ?? [],
  }, extras);
}

/** A página usa as cores do app; em "Igual ao sistema", as duas versões vão e o celular escolhe. */
function enviarCores() {
  const a = aparenciaAtual();
  const de = (modo: Modo) => { const tom = tomDe(a, modo); return coresDoCelular(variaveisDoTom(tom, modo), cores(a, tom), tom); };
  invoke("celular_cores", { tema: a.tema, escuro: de("escuro"), claro: de("claro") }).catch(() => {});
}

export function usePonteCelular(a: {
  /** Sessões como a barra lateral mostra (com nomes dados à mão). */
  sessoes: Session[];
  sessao: (id: string) => Session | undefined;
  carregar: (id: string) => Promise<void>;
  enviar: (id: string, texto: string) => void;
  responder: (id: string, pedido: string, escolha: "allow" | "deny", respostas?: Record<string, string>) => void;
  interromper: (id: string) => void;
  modelo: (id: string, valor: string) => void;
  tirarDaFila: (id: string, msg: string) => void;
}) {
  const ref = useRef(a);
  ref.current = a;

  useEffect(() => { enviarCores(); return aoMudarCores(enviarCores); }, []);

  useEffect(() => {
    let publicado = "";
    let n = 0;
    let ocupado = false;
    const passo = async () => {
      if (ocupado) return;
      ocupado = true;
      try {
        // Desligado: só o primeiro passo (religa o que estava ligado) e nada mais.
        if (n++ > 0 && !estado?.escolhido) return;
        const e = await lerCelular();
        if (!e.endereco || !e.aparelhos.some((x) => x.conectado)) { publicado = ""; return; }
        await Promise.all(e.olhando.map((id) => ref.current.carregar(id)));
        const conversas: Record<string, unknown> = {};
        for (const id of e.olhando) {
          const s = ref.current.sessao(id);
          if (s) conversas[id] = detalhe(s);
        }
        const dados = { lista: lista(ref.current.sessoes), conversas };
        const t = JSON.stringify(dados);
        if (t !== publicado) { await invoke("celular_publicar", dados); publicado = t; }
      } catch { /* tenta de novo no próximo passo */ } finally { ocupado = false; }
    };
    passo();
    const relogio = setInterval(passo, 600);

    const executar = async (sessao: string, comando: unknown): Promise<string | null> => {
      await ref.current.carregar(sessao);
      const s = ref.current.sessao(sessao);
      const v = validar(comando, s, !!s && bloqueada(s), s ? pastaDe(s.cwd) : "", s ? modelOptions(s) : []);
      if ("erro" in v) return v.erro;
      const c: Comando = v.ok;
      if (c.tipo === "enviar") ref.current.enviar(sessao, c.texto);
      else if (c.tipo === "responder") ref.current.responder(sessao, c.pedido, c.escolha, c.respostas);
      else if (c.tipo === "modelo") ref.current.modelo(sessao, c.valor);
      else if (c.tipo === "tirar_fila") ref.current.tirarDaFila(sessao, c.msg);
      else ref.current.interromper(sessao);
      return null;
    };
    const ouvir = listen<{ id: string; comando: any }>("celular-comando", ({ payload }) => {
      executar(String(payload.comando.sessao), payload.comando)
        .catch((e) => String(e))
        .then((erro) => invoke("celular_resultado", { id: payload.id, erro }));
    });
    return () => { clearInterval(relogio); ouvir.then((f) => f()); };
  }, []);
}
