//! Koda no celular (specs/017): liga o servidor à interface.

mod servidor;

use serde::Serialize;
use serde_json::{json, Value};
use servidor::{Aviso, NoAr, Nucleo};
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

const PORTA: u16 = 47123;

#[derive(Default)]
pub struct Celular(Mutex<Interno>);

#[derive(Default)]
struct Interno {
    nucleo: Option<Arc<Nucleo>>,
    no_ar: Option<NoAr>,
}

#[derive(Serialize)]
pub struct Rede {
    nome: String,
    ip: String,
    vpn: bool,
}

/// Nomes que NetBird, WireGuard, Tailscale, ZeroTier e OpenVPN costumam usar.
fn eh_vpn(nome: &str) -> bool {
    let n = nome.to_lowercase();
    ["wt", "wg", "tailscale", "zt", "tun", "utun", "netbird", "zerotier", "wireguard"].iter().any(|p| n.starts_with(p))
}

fn redes() -> Vec<Rede> {
    let mut r: Vec<Rede> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| !i.is_loopback())
        .filter(|i| !["docker", "br-", "veth", "virbr"].iter().any(|p| i.name.starts_with(p)))
        .filter_map(|i| match i.ip() {
            IpAddr::V4(ip) if !ip.is_link_local() => Some(Rede { vpn: eh_vpn(&i.name), nome: i.name, ip: ip.to_string() }),
            _ => None,
        })
        .collect();
    r.sort_by_key(|x| !x.vpn);
    r
}

fn nucleo(app: &AppHandle, i: &mut Interno) -> Result<Arc<Nucleo>, String> {
    if let Some(n) = &i.nucleo {
        return Ok(n.clone());
    }
    let arquivo = app.path().app_data_dir().map_err(|e| e.to_string())?.join("celular.json");
    let a = app.clone();
    let n = Nucleo::novo(arquivo, Arc::new(move |aviso| {
        let _ = match aviso {
            Aviso::Pedido { id, nome, numero } => a.emit_to("main", "celular-pedido", json!({ "id": id, "nome": nome, "numero": numero })),
            Aviso::Comando { id, aparelho, comando } => a.emit_to("main", "celular-comando", json!({ "id": id, "aparelho": aparelho, "comando": comando })),
        };
    }));
    i.nucleo = Some(n.clone());
    Ok(n)
}

fn abrir(n: Arc<Nucleo>, ip: &str) -> Result<NoAr, String> {
    if !redes().iter().any(|r| r.ip == ip) {
        return Err(format!("A rede {ip} não está disponível. Confira a VPN e escolha de novo."));
    }
    let ip: IpAddr = ip.parse().map_err(|_| "endereço inválido")?;
    NoAr::ligar(n, SocketAddr::new(ip, PORTA))
}

/// Estado para a interface. Se estava ligado e a rede voltou, religa no mesmo endereço (nunca em outro).
#[tauri::command]
pub fn celular_estado(app: AppHandle, c: State<Celular>) -> Result<Value, String> {
    let mut i = c.0.lock().unwrap();
    let n = nucleo(&app, &mut i)?;
    let redes = redes();
    let escolhido = n.ligado_em();
    let presente = escolhido.as_ref().is_some_and(|ip| redes.iter().any(|r| &r.ip == ip));
    let mut aviso = None;
    if !presente {
        i.no_ar = None;
        if let Some(ip) = &escolhido {
            aviso = Some(format!("A rede {ip} sumiu. O acesso volta quando ela voltar."));
        }
    } else if i.no_ar.is_none() {
        match abrir(n.clone(), escolhido.as_deref().unwrap_or_default()) {
            Ok(s) => i.no_ar = Some(s),
            Err(e) => aviso = Some(e),
        }
    }
    let mut v = n.situacao();
    v["redes"] = json!(redes);
    v["escolhido"] = json!(escolhido);
    v["endereco"] = json!(i.no_ar.as_ref().map(|s| s.endereco.to_string()));
    v["aviso"] = json!(aviso);
    Ok(v)
}

#[tauri::command]
pub fn celular_ligar(app: AppHandle, c: State<Celular>, ip: String) -> Result<(), String> {
    let mut i = c.0.lock().unwrap();
    let n = nucleo(&app, &mut i)?;
    i.no_ar = None; // libera a porta antes de abrir na outra rede
    i.no_ar = Some(abrir(n.clone(), &ip)?);
    n.lembrar_ligado(Some(ip))
}

#[tauri::command]
pub fn celular_desligar(app: AppHandle, c: State<Celular>) -> Result<(), String> {
    let mut i = c.0.lock().unwrap();
    i.no_ar = None;
    nucleo(&app, &mut i)?.lembrar_ligado(None)
}

#[derive(Serialize)]
pub struct Qr {
    url: String,
    svg: String,
}

#[tauri::command]
pub fn celular_qr(app: AppHandle, c: State<Celular>) -> Result<Qr, String> {
    let mut i = c.0.lock().unwrap();
    let n = nucleo(&app, &mut i)?;
    let e = i.no_ar.as_ref().ok_or("Ligue o acesso primeiro.")?.endereco;
    // O código vai depois do #, que o navegador não envia ao servidor.
    let url = format!("http://{e}/#c={}", n.novo_codigo());
    let svg = qrcode::QrCode::new(url.as_bytes())
        .map_err(|e| e.to_string())?
        .render::<qrcode::render::svg::Color>()
        .min_dimensions(220, 220)
        .build();
    Ok(Qr { url, svg })
}

fn com_nucleo<T>(app: &AppHandle, c: &State<Celular>, f: impl FnOnce(&Nucleo) -> T) -> Result<T, String> {
    let n = nucleo(app, &mut c.0.lock().unwrap())?;
    Ok(f(&n))
}

#[tauri::command]
pub fn celular_decidir(app: AppHandle, c: State<Celular>, pedido: String, aceito: bool) -> Result<(), String> {
    com_nucleo(&app, &c, |n| n.decidir(&pedido, aceito))
}

#[tauri::command]
pub fn celular_remover(app: AppHandle, c: State<Celular>, id: String) -> Result<(), String> {
    com_nucleo(&app, &c, |n| n.remover(&id))?
}

#[tauri::command]
pub fn celular_publicar(app: AppHandle, c: State<Celular>, lista: Value, conversas: HashMap<String, Value>) -> Result<(), String> {
    com_nucleo(&app, &c, |n| n.publicar(lista, conversas))
}

/// Cores que a página do celular usa (specs/023).
#[tauri::command]
pub fn celular_cores(app: AppHandle, c: State<Celular>, tema: String, escuro: HashMap<String, String>, claro: HashMap<String, String>) -> Result<(), String> {
    com_nucleo(&app, &c, |n| n.vestir(&tema, &escuro, &claro))
}

#[tauri::command]
pub fn celular_resultado(app: AppHandle, c: State<Celular>, id: String, erro: Option<String>) -> Result<(), String> {
    com_nucleo(&app, &c, |n| n.resultado(&id, erro))
}
