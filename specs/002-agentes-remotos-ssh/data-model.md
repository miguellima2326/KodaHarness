# Modelo de dados (Fase 1): agentes em outra máquina

## Maquina

Guardada em `Settings.machines` (lista).

| Campo | Tipo | Regra |
|---|---|---|
| `id` | texto | gerado no cadastro; nunca muda; usado na pasta `ssh://<id>/…` |
| `name` | texto | obrigatório, nome amigável ("PC 3060") |
| `target` | texto | obrigatório; `usuario@host`, `host`, `usuario@host:porta`→ convertido para `-p`, ou apelido do `~/.ssh/config`. Não pode começar com `-` |
| `path` | texto ou vazio | PATH capturado no último teste (research §2) |
| `home` | texto ou vazio | pasta pessoal remota (início do seletor) |
| `os` | texto ou vazio | ex.: "Linux 7.2.9-zen1-1-zen" |
| `bins` | mapa programa → caminho | agentes e ferramentas encontrados no último teste |
| `testedAt` | data ou vazio | |
| `lastDir` | texto ou vazio | última pasta usada nessa máquina (FR-006) |

## PastaDaSessao

Texto. Local: caminho comum. Remota: `ssh://<id>/<caminho absoluto>`.

| Operação | Regra |
|---|---|
| `separar(pasta)` | → `{ machineId?, path }`; sem prefixo = local |
| `juntar(id, path)` | `path` precisa ser absoluto (`/…`) |
| `rebasear(base, path)` | caminho devolvido pelo git ganha a máquina de `base` |

## ResultadoDoTeste

| Campo | Tipo |
|---|---|
| `tipo` | `"ok" \| "chave-desconhecida" \| "chave-mudou" \| "sem-chave" \| "nao-respondeu" \| "nome-desconhecido" \| "nao-suportado" \| "erro"` |
| `mensagem` | texto em português |
| `os`, `path`, `home`, `bins` | quando `ok` |
| `chaves` | quando `chave-desconhecida`: `{ impressoes: string[], linhas: string[] }` |

## Sessão remota (processo)

No Rust, `Live` ganha `remote: Option<{ target, pid }>`; o `pid` vem da linha `KODA_PID` e é usado para encerrar o grupo remoto.
