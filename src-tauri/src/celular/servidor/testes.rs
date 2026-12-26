use super::*;
use std::io::Write;
use std::net::TcpStream;

struct Resposta {
    status: u16,
    texto: String,
}

impl Resposta {
    fn json(&self) -> Value {
        serde_json::from_str(self.texto.split_once("\r\n\r\n").unwrap().1).unwrap()
    }
    fn cookie(&self) -> Option<String> {
        self.texto.lines().find_map(|l| l.strip_prefix("Set-Cookie: ")).map(|c| c.split(';').next().unwrap().to_string())
    }
}

fn pedir(e: SocketAddr, metodo: &str, rota: &str, cabecalhos: &[(&str, &str)], corpo: &str) -> Resposta {
    let mut s = TcpStream::connect(e).unwrap();
    let mut t = format!("{metodo} {rota} HTTP/1.1\r\nConnection: close\r\nContent-Length: {}\r\n", corpo.len());
    if !cabecalhos.iter().any(|(k, _)| *k == "Host") {
        t += &format!("Host: {e}\r\n");
    }
    for (k, v) in cabecalhos {
        t += &format!("{k}: {v}\r\n");
    }
    write!(s, "{t}\r\n{corpo}").unwrap();
    let mut texto = String::new();
    s.read_to_string(&mut texto).unwrap();
    Resposta { status: texto.split(' ').nth(1).unwrap().parse().unwrap(), texto }
}

fn post(e: SocketAddr, rota: &str, cookie: &str, corpo: Value) -> Resposta {
    let origem = format!("http://{e}");
    pedir(e, "POST", rota, &[("Origin", &origem), ("Cookie", cookie)], &corpo.to_string())
}

/// Sobe o servidor de verdade numa porta livre. Comandos com texto "falha" são recusados.
fn subir() -> (Arc<Nucleo>, NoAr) {
    let arquivo = std::env::temp_dir().join(format!("koda-celular-{}.json", segredo()));
    let volta: Arc<Mutex<Option<std::sync::Weak<Nucleo>>>> = Default::default();
    let v = volta.clone();
    let n = Nucleo::novo(arquivo, Arc::new(move |a| {
        if let Aviso::Comando { id, comando, .. } = a {
            let n = v.lock().unwrap().as_ref().and_then(|w| w.upgrade()).unwrap();
            n.resultado(&id, (comando["texto"] == "falha").then(|| "recusado".to_string()));
        }
    }));
    *volta.lock().unwrap() = Some(Arc::downgrade(&n));
    let s = NoAr::ligar(n.clone(), "127.0.0.1:0".parse().unwrap()).unwrap();
    (n, s)
}

fn parear(n: &Nucleo, e: SocketAddr) -> String {
    let codigo = n.novo_codigo();
    let p = post(e, "/api/parear", "", json!({ "codigo": codigo, "nome": "teste" })).json();
    let pedido = p["pedido"].as_str().unwrap().to_string();
    let espera = post(e, "/api/retirar", "", json!({ "pedido": pedido }));
    assert_eq!(espera.json()["aceito"], false);
    assert!(espera.cookie().is_none());
    n.decidir(&pedido, true);
    post(e, "/api/retirar", "", json!({ "pedido": pedido })).cookie().unwrap()
}

#[test]
fn sem_parear_nao_entrega_nada() {
    let (n, s) = subir();
    n.publicar(json!([{ "titulo": "segredo" }]), Default::default());
    let r = pedir(s.endereco, "GET", "/api/estado", &[], "");
    assert_eq!(r.status, 401);
    assert!(!r.texto.contains("segredo"));
    assert_eq!(post(s.endereco, "/api/comando", "koda=inventado", json!({ "tipo": "enviar", "sessao": "a" })).status, 401);
    assert_eq!(pedir(s.endereco, "GET", "/", &[], "").status, 200);
}

#[test]
fn codigo_vale_uma_vez_e_trava_apos_erros() {
    let (n, s) = subir();
    let codigo = n.novo_codigo();
    let corpo = json!({ "codigo": codigo, "nome": "x" });
    assert_eq!(post(s.endereco, "/api/parear", "", corpo.clone()).status, 200);
    assert_eq!(post(s.endereco, "/api/parear", "", corpo).status, 403);
    let codigo = n.novo_codigo();
    for _ in 0..MAX_ERROS {
        assert_eq!(post(s.endereco, "/api/parear", "", json!({ "codigo": "errado" })).status, 403);
    }
    assert_eq!(post(s.endereco, "/api/parear", "", json!({ "codigo": codigo })).status, 403);
}

#[test]
fn recusado_no_pc_nao_entra() {
    let (n, s) = subir();
    let codigo = n.novo_codigo();
    let p = post(s.endereco, "/api/parear", "", json!({ "codigo": codigo })).json();
    n.decidir(p["pedido"].as_str().unwrap(), false);
    let r = post(s.endereco, "/api/retirar", "", json!({ "pedido": p["pedido"] }));
    assert_eq!(r.status, 403);
    assert!(r.cookie().is_none());
}

#[test]
fn pareado_ve_comanda_e_perde_acesso_ao_ser_removido() {
    let (n, s) = subir();
    let c = parear(&n, s.endereco);
    n.publicar(json!([1]), HashMap::from([("a".to_string(), json!({ "itens": [] }))]));
    let r = pedir(s.endereco, "GET", "/api/estado?s=a", &[("Cookie", &c)], "");
    assert_eq!(r.json()["conversa"]["itens"], json!([]));
    assert_eq!(n.situacao()["olhando"], json!(["a"]));
    assert_eq!(post(s.endereco, "/api/comando", &c, json!({ "tipo": "enviar", "sessao": "a", "texto": "oi" })).status, 200);
    assert_eq!(post(s.endereco, "/api/comando", &c, json!({ "tipo": "enviar", "sessao": "a", "texto": "falha" })).status, 409);
    assert_eq!(post(s.endereco, "/api/comando", &c, json!({ "tipo": "terminal", "sessao": "a" })).status, 400);
    assert_eq!(n.situacao()["registro"].as_array().unwrap().len(), 1);
    let id = n.situacao()["aparelhos"][0]["id"].as_str().unwrap().to_string();
    n.remover(&id).unwrap();
    assert_eq!(pedir(s.endereco, "GET", "/api/estado", &[("Cookie", &c)], "").status, 401);
}

#[test]
fn recusa_outro_host_e_outra_origem() {
    let (n, s) = subir();
    let c = parear(&n, s.endereco);
    assert_eq!(pedir(s.endereco, "GET", "/api/estado", &[("Host", "malicioso.example"), ("Cookie", &c)], "").status, 421);
    let r = pedir(s.endereco, "POST", "/api/comando", &[("Origin", "http://malicioso.example"), ("Cookie", &c)], "{}");
    assert_eq!(r.status, 403);
    assert_eq!(pedir(s.endereco, "POST", "/api/comando", &[("Cookie", &c)], "{}").status, 403);
}

#[test]
fn nao_escuta_em_todas_as_redes_e_fecha_a_porta() {
    let (n, s) = subir();
    assert!(NoAr::ligar(n, "0.0.0.0:0".parse().unwrap()).is_err());
    let e = s.endereco;
    drop(s);
    std::thread::sleep(Duration::from_millis(100));
    assert!(TcpStream::connect(e).is_err());
}

fn mapa(v: &[(&str, &str)]) -> HashMap<String, String> {
    v.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
}

#[test]
fn tema_so_aceita_nomes_conhecidos_e_cores() {
    let (n, s) = subir();
    let pegar = || pedir(s.endereco, "GET", "/tema.css", &[], "").texto.split_once("\r\n\r\n").unwrap().1.to_string();
    assert_eq!(pegar(), "", "antes de o app mandar, valem as cores do pagina.css");

    let escuro = mapa(&[
        ("bg", "#000000"),
        ("ambar-fundo", "#f2c25c0d"),
        ("panel", "#fff} body{display:none"),
        ("texto", "url(http://x.test/a)"),
        ("muted", "#12345"),
        ("fraco", "#ééé"),
        ("mono", "#111111"),
        ("x} body{display:none} :root{--y", "#222222"),
    ]);
    let claro = mapa(&[("bg", "#ffffff")]);
    n.vestir("escuro", &escuro, &claro);
    assert_eq!(pegar(), ":root { --bg: #000000; --ambar-fundo: #f2c25c0d; color-scheme: dark; }\n");
    n.vestir("claro", &escuro, &claro);
    assert_eq!(pegar(), ":root { --bg: #ffffff; color-scheme: light; }\n");
    n.vestir("sistema", &escuro, &claro);
    assert_eq!(
        pegar(),
        ":root { --bg: #000000; --ambar-fundo: #f2c25c0d; color-scheme: dark; }\n@media (prefers-color-scheme: light) { :root { --bg: #ffffff; color-scheme: light; } }\n"
    );
}

#[test]
fn toda_cor_do_tema_existe_na_pagina() {
    let raiz = ESTILO.split_once(":root {").unwrap().1.split_once('}').unwrap().0;
    for nome in CORES {
        assert!(raiz.contains(&format!("--{nome}: #")), "--{nome} não está no pagina.css");
    }
    assert!(PAGINA.find("/pagina.css") < PAGINA.find("/tema.css"));
}
