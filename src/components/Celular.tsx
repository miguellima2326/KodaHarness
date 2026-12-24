import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AlertCircle, Smartphone, Trash2 } from "lucide-react";
import { lerCelular, useCelular } from "../celular";

const PORTA = 47123;

type SistemaPc = "linux" | "windows" | "mac";
type SistemaCel = "android" | "iphone";

const sistemaDoPc = (): SistemaPc => (/Windows/i.test(navigator.userAgent) ? "windows" : /Mac/i.test(navigator.userAgent) ? "mac" : "linux");

const Cmd = ({ children }: { children: string }) => <code className="cel-cmd">{children}</code>;

function Abas<T extends string>({ opcoes, valor, onChange }: { opcoes: [T, string][]; valor: T; onChange: (v: T) => void }) {
  return (
    <div className="cel-redes">
      {opcoes.map(([id, nome]) => <button key={id} type="button" className={`chip ${valor === id ? "sel" : ""}`} onClick={() => onChange(id)}>{nome}</button>)}
    </div>
  );
}

/** Passo a passo na própria tela, por plataforma (comandos da documentação do NetBird). */
function ComoUsar({ rede }: { rede?: { nome: string; vpn: boolean } }) {
  const [pc, setPc] = useState<SistemaPc>(sistemaDoPc);
  const [cel, setCel] = useState<SistemaCel>("android");
  const placa = rede?.nome ?? "wt0";
  return (
    <details className="cel-ajuda">
      <summary>Como usar, em casa e fora (VPN)</summary>
      <p><b>Em casa, pelo Wi-Fi:</b> escolha a rede do Wi-Fi, ligue o acesso e clique em “Parear um celular”. O celular precisa estar no mesmo Wi-Fi.</p>
      <p><b>De qualquer lugar:</b> uma VPN liga o PC e o celular numa rede particular e criptografada. Com o NetBird:</p>

      <div className="field-label">1. No computador</div>
      <Abas opcoes={[["linux", "Linux"], ["windows", "Windows"], ["mac", "macOS"]]} valor={pc} onChange={setPc} />
      {pc === "linux" && (
        <>
          <p>Arch (pacote do AUR):</p>
          <Cmd>yay -S netbird</Cmd>
          <Cmd>sudo systemctl enable --now netbird@main.service</Cmd>
          <p>Ubuntu, Debian, Fedora e outros:</p>
          <Cmd>curl -fsSL https://pkgs.netbird.io/install.sh | sh</Cmd>
          <p>Depois, entre na conta (abre o navegador):</p>
          <Cmd>netbird up</Cmd>
        </>
      )}
      {pc === "windows" && (
        <ol>
          <li>Baixe o instalador em <code>https://pkgs.netbird.io/windows/x64</code> e instale.</li>
          <li>Abra o NetBird na bandeja, clique em <b>Connect</b> e entre na conta.</li>
        </ol>
      )}
      {pc === "mac" && (
        <ol>
          <li>Baixe o instalador para Apple Silicon em <code>https://pkgs.netbird.io/macos/arm64</code> (Intel: <code>…/macos/amd64</code>).</li>
          <li>Abra o NetBird, clique em <b>Connect</b> e entre na conta.</li>
        </ol>
      )}

      <div className="field-label">2. No celular</div>
      <Abas opcoes={[["android", "Android"], ["iphone", "iPhone"]]} valor={cel} onChange={setCel} />
      <ol>
        <li>Instale o app do NetBird pela {cel === "android" ? "Google Play" : "App Store"}.</li>
        <li>Abra, toque no botão de conectar e aceite a permissão de VPN.</li>
        <li>Entre na <b>mesma conta</b> do computador.</li>
      </ol>

      <div className="field-label">3. No Koda</div>
      <ol>
        <li>Desligue o acesso, escolha a rede marcada como <b>VPN</b>, ligue e pareie de novo (o endereço muda).</li>
        <li>Para conferir, desligue o Wi-Fi do celular e abra a página pelos dados móveis.</li>
      </ol>

      <div className="field-label">A página não abre? Firewall do computador</div>
      {pc === "linux" && (
        <>
          <p>Com ufw, libere a porta na rede escolhida (para fechar depois: <code>sudo ufw delete allow …</code> com o mesmo resto):</p>
          <Cmd>{`sudo ufw allow in on ${placa} to any port ${PORTA} proto tcp`}</Cmd>
          <p>Com firewalld (Fedora), vale até reiniciar:</p>
          <Cmd>{`sudo firewall-cmd --add-port=${PORTA}/tcp`}</Cmd>
        </>
      )}
      {pc === "windows" && (
        <>
          <p>Se o Windows perguntar, permita o Koda. Ou, num terminal como administrador:</p>
          <Cmd>{`netsh advfirewall firewall add rule name="Koda celular" dir=in action=allow protocol=TCP localport=${PORTA}`}</Cmd>
          <p>Para fechar depois:</p>
          <Cmd>netsh advfirewall firewall delete rule name="Koda celular"</Cmd>
        </>
      )}
      {pc === "mac" && <p>Se o macOS perguntar se o Koda pode receber conexões, clique em <b>Permitir</b>. Também em Ajustes do Sistema &gt; Rede &gt; Firewall &gt; Opções.</p>}
      <p className="faint">Qualquer outra VPN também serve (WireGuard, ZeroTier): é só escolher a rede dela.</p>
    </details>
  );
}

/** Configurações > Celular (specs/017). */
export function CelularSettings() {
  const e = useCelular();
  const [ip, setIp] = useState("");
  const [qr, setQr] = useState<{ url: string; svg: string } | null>(null);
  const [erro, setErro] = useState("");
  const fazer = (p: Promise<unknown>) => { setErro(""); p.then(() => lerCelular()).catch((x) => setErro(String(x))); };
  useEffect(() => { fazer(lerCelular()); const t = setInterval(() => lerCelular().catch(() => {}), 2000); return () => clearInterval(t); }, []);
  // QR usado (há um pedido) ou vencido: some.
  useEffect(() => { if (e?.pedidos.length || !e?.endereco) setQr(null); }, [e?.pedidos.length, e?.endereco]);
  useEffect(() => { if (!qr) return; const t = setTimeout(() => setQr(null), 300_000); return () => clearTimeout(t); }, [qr]);
  if (!e) return <p className="muted">{erro || "Carregando…"}</p>;

  const escolhida = e.redes.find((r) => r.ip === (e.escolhido ?? ip)) ?? e.redes[0];
  return (
    <>
      <h2>Celular</h2>
      <p className="muted">Ver conversas, responder e aprovar pelo navegador do celular. O Koda precisa estar aberto e o PC ligado.</p>
      {(erro || e.aviso) && <div className="notice error"><AlertCircle size={14} /> {erro || e.aviso}</div>}
      <div className="field-label">Rede em que o Koda atende</div>
      <div className="cel-redes">
        {e.redes.map((r) => (
          <button key={r.ip} className={`btn ${r.ip === escolhida?.ip ? "primary" : ""}`} disabled={!!e.escolhido} onClick={() => setIp(r.ip)}>
            {r.nome} · {r.ip}{r.vpn ? " · VPN" : ""}
          </button>
        ))}
        {!e.redes.length && <span className="faint">Nenhuma rede encontrada.</span>}
      </div>
      {escolhida && !escolhida.vpn && (
        <div className="notice error"><AlertCircle size={14} /> Esta rede não parece ser uma VPN: o tráfego vai sem criptografia, e quem estiver nela pode capturar o acesso.</div>
      )}
      <div className="cel-redes">
        {e.escolhido
          ? <button className="btn" onClick={() => { setQr(null); fazer(invoke("celular_desligar")); }}>Desligar acesso</button>
          : <button className="btn primary" disabled={!escolhida} onClick={() => fazer(invoke("celular_ligar", { ip: escolhida!.ip }))}>Ligar acesso</button>}
        {e.endereco && <button className="btn" onClick={() => fazer(invoke<{ url: string; svg: string }>("celular_qr").then(setQr))}>Parear um celular</button>}
      </div>
      {qr && (
        <div className="cel-qr">
          <img alt="QR code para parear" src={`data:image/svg+xml;utf8,${encodeURIComponent(qr.svg)}`} />
          <span className="faint">Vale uma vez, por 5 minutos. Sem câmera, abra no celular:</span>
          <code>{qr.url}</code>
        </div>
      )}
      <ComoUsar rede={escolhida} />
      <div className="field-label">Aparelhos</div>
      {!e.aparelhos.length && <p className="faint">Nenhum pareado.</p>}
      {e.aparelhos.map((a) => (
        <div key={a.id} className="cel-linha">
          <Smartphone size={14} /> <span>{a.nome}</span>
          <span className="faint">{a.conectado ? "conectado" : `pareado em ${new Date(a.criado).toLocaleDateString("pt-BR")}`}</span>
          <button className="icon-btn" title="Remover" onClick={() => fazer(invoke("celular_remover", { id: a.id }))}><Trash2 size={14} /></button>
        </div>
      ))}
      {e.registro.length > 0 && <div className="field-label">Feito pelo celular</div>}
      {e.registro.map((r, i) => (
        <div key={i} className="cel-linha faint">{new Date(r.quando).toLocaleString("pt-BR")} · {r.aparelho} · {r.acao}</div>
      ))}
    </>
  );
}

/** Pedido de pareamento (em qualquer tela) e aviso de que há celular conectado. */
export function CelularAvisos({ onAbrir }: { onAbrir: () => void }) {
  const e = useCelular();
  const p = e?.pedidos[0];
  const conectados = e?.endereco ? e.aparelhos.filter((a) => a.conectado) : [];
  const decidir = (aceito: boolean) => invoke("celular_decidir", { pedido: p!.id, aceito }).then(() => lerCelular());
  return (
    <>
      {conectados.length > 0 && (
        <button className="cel-chip" onClick={onAbrir}><Smartphone size={12} /> {conectados.map((a) => a.nome).join(", ")} conectado</button>
      )}
      {p && (
        <div className="overlay">
          <div className="modal">
            <div className="modal-head"><h2>Aceitar este aparelho?</h2></div>
            <p>{p.nome} quer ver e responder suas sessões. Confira se o celular mostra o mesmo número:</p>
            <div className="cel-numero">{p.numero}</div>
            <div className="modal-foot">
              <button className="btn" autoFocus onClick={() => decidir(false)}>Recusar</button>
              <button className="btn primary" onClick={() => decidir(true)}>Aceitar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
