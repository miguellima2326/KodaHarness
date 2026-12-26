//! Servidor da página do celular (specs/017). Não depende do Tauri: o que precisa chegar à
//! interface sai pelo `avisar`, e por isso dá para testar com requisições de verdade.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::Read;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Method, Request, Response, Server};
use uuid::Uuid;

const PAGINA: &str = include_str!("pagina.html");
const SCRIPT: &str = include_str!("pagina.js");
const MARKDOWN: &str = include_str!("md.js");
const LOGO: &str = include_str!("../../../public/koda.svg");
const ESTILO: &str = include_str!("pagina.css");

/// O código do QR vale 5 minutos e uma vez só (FR-004).
const VALIDADE_CODIGO: Duration = Duration::from_secs(300);
const MAX_ERROS: u32 = 5;
const MAX_CORPO: u64 = 64 * 1024;
const MAX_REGISTRO: usize = 200;
/// Sem pedir nada por este tempo, o celular deixa de contar como conectado.
const CONECTADO: Duration = Duration::from_secs(6);
const THREADS: usize = 4;

#[derive(Serialize, Deserialize, Clone)]
pub struct Aparelho {
    pub id: String,
    pub nome: String,
    /// SHA-256 da credencial: o arquivo não serve para entrar.
    pub hash: String,
    pub criado: u64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Registro {
    pub quando: u64,
    pub aparelho: String,
    pub acao: String,
}

#[derive(Serialize, Deserialize, Default)]
pub struct Guardado {
    #[serde(default)]
    pub aparelhos: Vec<Aparelho>,
    #[serde(default)]
    pub registro: Vec<Registro>,
    /// Endereço escolhido da última vez que o acesso estava ligado.
    #[serde(default)]
    pub ligado_em: Option<String>,
}

struct Pedido {
    nome: String,
    numero: String,
    criado: Instant,
    /// None = esperando a pessoa no PC.
    aceito: Option<bool>,
}

struct Codigo {
    valor: String,
    criado: Instant,
    erros: u32,
}

#[derive(Default)]
struct Publicado {
    lista: Value,
    conversas: HashMap<String, Value>,
}

/// O que a interface precisa saber.
pub enum Aviso {
    Pedido { id: String, nome: String, numero: String },
    Comando { id: String, aparelho: String, comando: Value },
}

pub type Avisar = Arc<dyn Fn(Aviso) + Send + Sync>;

#[derive(Default)]
struct Memoria {
    codigo: Option<Codigo>,
    pedidos: HashMap<String, Pedido>,
    publicado: Publicado,
    /// Cores escolhidas no app, já em CSS. Vazio = valem as do `pagina.css`.
    tema: String,
    /// aparelho → última vez que pediu algo
    vistos: HashMap<String, Instant>,
    /// sessão → última vez que um celular pediu a conversa
    olhando: HashMap<String, Instant>,
    esperando: HashMap<String, SyncSender<Option<String>>>,
}

pub struct Nucleo {
    arquivo: PathBuf,
    guardado: Mutex<Guardado>,
    memoria: Mutex<Memoria>,
    avisar: Avisar,
}

fn agora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// 122 bits do gerador do sistema.
fn segredo() -> String {
    Uuid::new_v4().simple().to_string()
}

fn hash(t: &str) -> String {
    Sha256::digest(t.as_bytes()).iter().map(|b| format!("{b:02x}")).collect()
}

/// Variáveis do `pagina.css` que o app pode trocar.
const CORES: [&str; 21] = [
    "bg", "panel", "panel-2", "panel-3", "line", "linha", "texto", "muted", "fraco", "lista", "foco", "codigo", "destaque", "sobre-destaque",
    "borda-destaque", "limao", "ambar", "ambar-borda", "ambar-fundo", "erro", "erro-fundo",
];

/// Só `#rrggbb` e `#rrggbbaa`: o valor entra no CSS sem escape.
fn eh_cor(v: &str) -> bool {
    v.strip_prefix('#').is_some_and(|h| matches!(h.len(), 6 | 8) && h.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// Monta o `/tema.css`. Nome desconhecido ou valor que não é cor fica de fora.
fn css_do_tema(tema: &str, escuro: &HashMap<String, String>, claro: &HashMap<String, String>) -> String {
    let bloco = |esquema: &str, m: &HashMap<String, String>| {
        let vars: String = CORES.iter().filter_map(|n| m.get(*n).filter(|v| eh_cor(v)).map(|v| format!("--{n}: {v}; "))).collect();
        format!(":root {{ {vars}color-scheme: {esquema}; }}\n")
    };
    match tema {
        "claro" => bloco("light", claro),
        "sistema" => format!("{}@media (prefers-color-scheme: light) {{ {} }}\n", bloco("dark", escuro), bloco("light", claro).trim_end()),
        _ => bloco("dark", escuro),
    }
}

impl Nucleo {
    pub fn novo(arquivo: PathBuf, avisar: Avisar) -> Arc<Self> {
        let guardado = std::fs::read(&arquivo).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        Arc::new(Self { arquivo, guardado: Mutex::new(guardado), memoria: Default::default(), avisar })
    }

    fn gravar(&self, g: &Guardado) -> Result<(), String> {
        if let Some(p) = self.arquivo.parent() {
            std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
        }
        let mut o = std::fs::OpenOptions::new();
        o.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            o.mode(0o600);
        }
        let dados = serde_json::to_vec(g).map_err(|e| e.to_string())?;
        o.open(&self.arquivo)
            .and_then(|mut f| std::io::Write::write_all(&mut f, &dados))
            .map_err(|e| e.to_string())
    }

    pub fn ligado_em(&self) -> Option<String> {
        self.guardado.lock().unwrap().ligado_em.clone()
    }

    pub fn lembrar_ligado(&self, ip: Option<String>) -> Result<(), String> {
        let mut g = self.guardado.lock().unwrap();
        g.ligado_em = ip;
        self.gravar(&g)
    }

    /// Código novo para o QR; o anterior deixa de valer.
    pub fn novo_codigo(&self) -> String {
        let valor = segredo();
        self.memoria.lock().unwrap().codigo = Some(Codigo { valor: valor.clone(), criado: Instant::now(), erros: 0 });
        valor
    }

    /// A pessoa respondeu no PC se aceita o aparelho.
    pub fn decidir(&self, pedido: &str, aceito: bool) {
        if let Some(p) = self.memoria.lock().unwrap().pedidos.get_mut(pedido) {
            p.aceito = Some(aceito);
        }
    }

    pub fn remover(&self, id: &str) -> Result<(), String> {
        let mut g = self.guardado.lock().unwrap();
        g.aparelhos.retain(|a| a.id != id);
        self.memoria.lock().unwrap().vistos.remove(id);
        self.gravar(&g)
    }

    pub fn vestir(&self, tema: &str, escuro: &HashMap<String, String>, claro: &HashMap<String, String>) {
        self.memoria.lock().unwrap().tema = css_do_tema(tema, escuro, claro);
    }

    pub fn publicar(&self, lista: Value, conversas: HashMap<String, Value>) {
        self.memoria.lock().unwrap().publicado = Publicado { lista, conversas };
    }

    /// A interface terminou de executar um comando.
    pub fn resultado(&self, id: &str, erro: Option<String>) {
        if let Some(tx) = self.memoria.lock().unwrap().esperando.remove(id) {
            let _ = tx.try_send(erro);
        }
    }

    /// Para a tela de configurações: aparelhos, registro, quem está conectado e o que olham.
    pub fn situacao(&self) -> Value {
        let g = self.guardado.lock().unwrap();
        let m = self.memoria.lock().unwrap();
        let ativo = |t: &Instant| t.elapsed() < CONECTADO;
        json!({
            "aparelhos": g.aparelhos.iter().map(|a| json!({
                "id": a.id, "nome": a.nome, "criado": a.criado,
                "conectado": m.vistos.get(&a.id).is_some_and(ativo),
            })).collect::<Vec<_>>(),
            "registro": g.registro.iter().rev().take(50).collect::<Vec<_>>(),
            "olhando": m.olhando.iter().filter(|(_, t)| ativo(t)).map(|(s, _)| s).collect::<Vec<_>>(),
            "pedidos": m.pedidos.iter()
                .filter(|(_, p)| p.aceito.is_none() && p.criado.elapsed() < VALIDADE_CODIGO)
                .map(|(id, p)| json!({ "id": id, "nome": p.nome, "numero": p.numero }))
                .collect::<Vec<_>>(),
        })
    }

    fn registrar(&self, aparelho: &str, acao: String) {
        let mut g = self.guardado.lock().unwrap();
        g.registro.push(Registro { quando: agora(), aparelho: aparelho.into(), acao });
        let sobra = g.registro.len().saturating_sub(MAX_REGISTRO);
        g.registro.drain(..sobra);
        let _ = self.gravar(&g);
    }

    /// Aparelho dono da credencial do cookie.
    fn quem(&self, token: &str) -> Option<(String, String)> {
        let h = hash(token);
        let achado = self.guardado.lock().unwrap().aparelhos.iter().find(|a| a.hash == h).map(|a| (a.id.clone(), a.nome.clone()))?;
        self.memoria.lock().unwrap().vistos.insert(achado.0.clone(), Instant::now());
        Some(achado)
    }

    fn parear(&self, codigo: &str, nome: &str) -> Result<(String, String), (u16, &'static str)> {
        const INVALIDO: (u16, &str) = (403, "Código inválido ou vencido. Gere outro QR code no Koda.");
        let mut m = self.memoria.lock().unwrap();
        let c = m.codigo.as_mut().ok_or(INVALIDO)?;
        if c.criado.elapsed() > VALIDADE_CODIGO {
            m.codigo = None;
            return Err(INVALIDO);
        }
        if c.valor != codigo {
            c.erros += 1;
            if c.erros >= MAX_ERROS {
                m.codigo = None;
            }
            return Err(INVALIDO);
        }
        m.codigo = None;
        let nome: String = nome.chars().filter(|c| !c.is_control()).take(40).collect();
        let nome = if nome.trim().is_empty() { "Celular".to_string() } else { nome };
        let id = segredo();
        let numero = format!("{:04}", Uuid::new_v4().as_u128() % 10_000);
        m.pedidos.insert(id.clone(), Pedido { nome: nome.clone(), numero: numero.clone(), criado: Instant::now(), aceito: None });
        drop(m);
        (self.avisar)(Aviso::Pedido { id: id.clone(), nome, numero: numero.clone() });
        Ok((id, numero))
    }

    /// Consulta do celular enquanto a pessoa decide; aceito, entrega a credencial uma vez.
    fn retirar(&self, pedido: &str) -> Result<Option<String>, (u16, &'static str)> {
        let mut m = self.memoria.lock().unwrap();
        let p = m.pedidos.get(pedido).filter(|p| p.criado.elapsed() < VALIDADE_CODIGO).ok_or((403, "Pedido vencido."))?;
        match p.aceito {
            None => Ok(None),
            Some(false) => {
                m.pedidos.remove(pedido);
                Err((403, "O aparelho não foi aceito no PC."))
            }
            Some(true) => {
                let p = m.pedidos.remove(pedido).unwrap();
                drop(m);
                let token = segredo();
                let mut g = self.guardado.lock().unwrap();
                g.aparelhos.push(Aparelho { id: segredo(), nome: p.nome, hash: hash(&token), criado: agora() });
                self.gravar(&g).map_err(|_| (500, "Não consegui guardar o aparelho."))?;
                Ok(Some(token))
            }
        }
    }

    fn estado(&self, sessao: Option<&str>) -> Value {
        let mut m = self.memoria.lock().unwrap();
        if let Some(s) = sessao {
            m.olhando.insert(s.to_string(), Instant::now());
        }
        json!({
            "lista": m.publicado.lista,
            "conversa": sessao.and_then(|s| m.publicado.conversas.get(s)),
        })
    }

    fn comando(&self, aparelho: &str, comando: Value) -> Result<(), (u16, String)> {
        // Só o que a primeira versão permite; a interface confere de novo.
        let tipo = comando["tipo"].as_str().unwrap_or("");
        if !["enviar", "responder", "interromper", "modelo", "tirar_fila"].contains(&tipo) || !comando["sessao"].is_string() {
            return Err((400, "Comando não permitido.".into()));
        }
        let id = segredo();
        let (tx, rx) = sync_channel(1);
        self.memoria.lock().unwrap().esperando.insert(id.clone(), tx);
        let detalhe = match tipo {
            "enviar" => format!("enviou: {}", comando["texto"].as_str().unwrap_or("").chars().take(120).collect::<String>()),
            "responder" => if comando["escolha"] == "deny" { "negou um pedido".into() } else { "aprovou ou respondeu um pedido".into() },
            "modelo" => format!("trocou o modelo para {}", comando["valor"].as_str().unwrap_or("").chars().take(60).collect::<String>()),
            "tirar_fila" => "tirou uma mensagem da fila".into(),
            _ => "interrompeu".into(),
        };
        (self.avisar)(Aviso::Comando { id: id.clone(), aparelho: aparelho.into(), comando });
        let resposta = rx.recv_timeout(Duration::from_secs(5));
        self.memoria.lock().unwrap().esperando.remove(&id);
        match resposta {
            Ok(None) => {
                self.registrar(aparelho, detalhe);
                Ok(())
            }
            Ok(Some(e)) => Err((409, e)),
            Err(_) => Err((504, "O Koda não respondeu. Confira no PC antes de tentar de novo.".into())),
        }
    }
}

fn cabecalho(k: &str, v: &str) -> Header {
    Header::from_bytes(k.as_bytes(), v.as_bytes()).expect("cabeçalho fixo")
}

fn responder(req: Request, status: u16, tipo: &str, corpo: String, cookie: Option<String>) {
    let mut r = Response::from_string(corpo).with_status_code(status);
    for (k, v) in [
        ("Content-Type", tipo),
        ("Cache-Control", "no-store"),
        ("Content-Security-Policy", "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"),
        ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "no-referrer"),
    ] {
        r.add_header(cabecalho(k, v));
    }
    if let Some(t) = cookie {
        r.add_header(cabecalho("Set-Cookie", &format!("koda={t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000")));
    }
    let _ = req.respond(r);
}

fn ok(req: Request, v: Value, cookie: Option<String>) {
    responder(req, 200, "application/json", v.to_string(), cookie)
}

fn erro(req: Request, status: u16, m: &str) {
    responder(req, status, "application/json", json!({ "erro": m }).to_string(), None)
}

fn valor<'a>(req: &'a Request, nome: &'static str) -> Option<&'a str> {
    req.headers().iter().find(|h| h.field.equiv(nome)).map(|h| h.value.as_str())
}

fn atender(n: &Nucleo, host: &str, mut req: Request) {
    // Endereço diferente do nosso = outro site apontando para cá (DNS rebinding).
    if valor(&req, "Host") != Some(host) {
        return erro(req, 421, "Endereço não reconhecido.");
    }
    let url = req.url().to_string();
    let (rota, consulta) = url.split_once('?').unwrap_or((&url, ""));
    let parametro = |nome: &str| consulta.split('&').filter_map(|p| p.split_once('=')).find(|(k, _)| *k == nome).map(|(_, v)| v.to_string());

    let mut corpo = Value::Null;
    if *req.method() == Method::Post {
        // Pedido que muda algo só vale vindo da própria página.
        if valor(&req, "Origin") != Some(format!("http://{host}").as_str()) {
            return erro(req, 403, "Origem não permitida.");
        }
        let mut t = String::new();
        if req.as_reader().take(MAX_CORPO + 1).read_to_string(&mut t).is_err() || t.len() as u64 > MAX_CORPO {
            return erro(req, 413, "Mensagem grande demais.");
        }
        corpo = serde_json::from_str(&t).unwrap_or(Value::Null);
    }

    let aparelho = valor(&req, "Cookie")
        .and_then(|c| c.split(';').filter_map(|p| p.trim().split_once('=')).find(|(k, _)| *k == "koda"))
        .and_then(|(_, t)| n.quem(t));

    match (req.method().clone(), rota) {
        (Method::Get, "/") => responder(req, 200, "text/html; charset=utf-8", PAGINA.into(), None),
        (Method::Get, "/pagina.js") => responder(req, 200, "text/javascript; charset=utf-8", SCRIPT.into(), None),
        (Method::Get, "/md.js") => responder(req, 200, "text/javascript; charset=utf-8", MARKDOWN.into(), None),
        (Method::Get, "/koda.svg") => responder(req, 200, "image/svg+xml", LOGO.into(), None),
        (Method::Get, "/pagina.css") => responder(req, 200, "text/css; charset=utf-8", ESTILO.into(), None),
        (Method::Get, "/tema.css") => {
            let css = n.memoria.lock().unwrap().tema.clone();
            responder(req, 200, "text/css; charset=utf-8", css, None)
        }
        (Method::Post, "/api/parear") => match n.parear(corpo["codigo"].as_str().unwrap_or(""), corpo["nome"].as_str().unwrap_or("")) {
            Ok((pedido, numero)) => ok(req, json!({ "pedido": pedido, "numero": numero }), None),
            Err((s, m)) => erro(req, s, m),
        },
        (Method::Post, "/api/retirar") => match n.retirar(corpo["pedido"].as_str().unwrap_or("")) {
            Ok(t) => ok(req, json!({ "aceito": t.is_some() }), t),
            Err((s, m)) => erro(req, s, m),
        },
        (Method::Get, "/api/estado") => match aparelho {
            Some(_) => {
                let v = n.estado(parametro("s").as_deref());
                ok(req, v, None)
            }
            None => erro(req, 401, "Aparelho não pareado."),
        },
        (Method::Post, "/api/comando") => match aparelho {
            Some((_, nome)) => match n.comando(&nome, corpo) {
                Ok(()) => ok(req, json!({ "ok": true }), None),
                Err((s, m)) => erro(req, s, &m),
            },
            None => erro(req, 401, "Aparelho não pareado."),
        },
        _ => erro(req, 404, "Não encontrado."),
    }
}

/// Servidor no ar. Soltar (`drop`) fecha a porta.
pub struct NoAr {
    servidor: Arc<Server>,
    parar: Arc<AtomicBool>,
    threads: Vec<std::thread::JoinHandle<()>>,
    pub endereco: SocketAddr,
}

impl NoAr {
    /// Escuta só no endereço dado, nunca em todos (FR-002).
    pub fn ligar(nucleo: Arc<Nucleo>, endereco: SocketAddr) -> Result<Self, String> {
        if endereco.ip().is_unspecified() {
            return Err("Escolha uma rede específica.".into());
        }
        let servidor = Arc::new(Server::http(endereco).map_err(|e| format!("Não consegui abrir {endereco}: {e}"))?);
        let endereco = servidor.server_addr().to_ip().ok_or("endereço inválido")?;
        let parar = Arc::new(AtomicBool::new(false));
        let threads = (0..THREADS)
            .map(|_| {
                let (s, p, n) = (servidor.clone(), parar.clone(), nucleo.clone());
                std::thread::spawn(move || {
                    while !p.load(Ordering::SeqCst) {
                        if let Ok(Some(req)) = s.recv_timeout(Duration::from_millis(200)) {
                            if p.load(Ordering::SeqCst) {
                                break;
                            }
                            atender(&n, &endereco.to_string(), req);
                        }
                    }
                })
            })
            .collect();
        Ok(Self { servidor, parar, threads, endereco })
    }
}

impl Drop for NoAr {
    fn drop(&mut self) {
        self.parar.store(true, Ordering::SeqCst);
        self.servidor.unblock();
        for t in self.threads.drain(..) {
            let _ = t.join();
        }
    }
}

#[cfg(test)]
mod testes;
