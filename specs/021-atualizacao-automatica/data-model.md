# Modelo de dados

## Preferências (`Settings.atualizacao`)

| Campo | Valores | Padrão |
|---|---|---|
| `canal` | `estavel`, `devel` | `estavel` |
| `automatica` | sim, não | sim |

Fora das preferências: `koda.atualizacao.ultima` (data da última verificação). **Depois** vale até fechar o
app, então fica só na memória.

## Instalação

| Tipo | Atualiza |
|---|---|
| `appimage`, `nsis` | no app |
| `app` (macOS) | no app, só no Estável |
| `msi`, `deb`, `rpm` | pela página do release |
| `solto`, `dev` | não procura |

## Estados

```text
parado ──procurar──▶ procurando ──▶ em dia
                         │      └─▶ erro (só aparece se foi pedido pela pessoa)
                         ▼
                     disponível ──Depois──▶ adiada (até reabrir o Koda)
                         │
                     Atualizar
                         ▼
                      baixando ──falha──▶ erro ──tentar de novo──▶ baixando
                         │
             ┌───────────┴───────────┐
          ocupado                  livre
             ▼                       │
       esperando agentes             │
        │         │                  │
     cancelar   terminaram           │
        ▼         ▼                  ▼
   disponível   confirmar      instalando ──falha──▶ erro (versão atual segue)
                  └── Reiniciar ─────┘
                                     └──▶ reabre na versão nova
```

- Com terminal rodando comando, o estado "livre" também passa por **confirmar**, com o aviso.
- Antes de instalar, a regra de ocupado é conferida de novo. Se um agente voltou a trabalhar, volta a esperar.
- Trocar de canal descarta o que foi encontrado ou baixado e procura outra vez.
- O arquivo baixado fica no cache, um por vez. É apagado ao cancelar, ao trocar de canal e ao abrir o Koda.
  A assinatura é conferida no download e de novo na instalação.

## Versão

`MAIOR.MENOR.CORREÇÃO`, só números. `CORREÇÃO` até 999 no Estável e a partir de 1001 no Devel.
