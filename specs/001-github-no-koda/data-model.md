# Modelo de dados (Fase 1): GitHub dentro do Koda

Tudo fica em memória na interface, exceto a preferência de destino.

## GhEstado

Se a integração pode ser usada na pasta da sessão.

| Campo | Tipo | Regra |
|---|---|---|
| `tipo` | `"sem-gh" \| "sem-login" \| "sem-github" \| "ok"` | checado nessa ordem (research §2) |
| `repo` | `{ nomeComDono: string; branchPadrao: string }` | só quando `tipo = "ok"` |

## PrDaSessao

O PR mais recente da branch atual.

| Campo | Tipo | Regra |
|---|---|---|
| `numero` | número | |
| `titulo` | texto | |
| `url` | texto | abre no navegador (FR-007) |
| `situacao` | `"rascunho" \| "aberto" \| "aceito" \| "fechado"` | `isDraft` → rascunho; `state` OPEN/MERGED/CLOSED |
| `origem`, `destino` | texto | `headRefName`, `baseRefName` |

Transições: rascunho → aberto → (aceito \| fechado). Só a pessoa, no GitHub, muda a situação; o Koda nunca aceita (FR-008).

## Verificacao

| Campo | Tipo | Regra |
|---|---|---|
| `nome` | texto | |
| `situacao` | `"passou" \| "falhou" \| "rodando" \| "ignorada" \| "cancelada"` | de `bucket`: pass/fail/pending/skipping/cancel |
| `link` | texto | `.../actions/runs/<run>/job/<job>` |
| `job` | número ou vazio | extraído do link; necessário para o log da falha |

**Resumo do PR** (indicador único): `falhou` se alguma falhou → senão `rodando` se alguma roda → senão `passou` se alguma passou → senão `sem-verificacoes`.

## FalhaDaEsteira

O que vai para o agente (FR-011).

| Campo | Tipo | Regra |
|---|---|---|
| `verificacao` | texto | nome da verificação |
| `passo` | texto | nome do passo que falhou (2ª coluna do log) |
| `linhas` | texto | últimas 150 linhas, sem prefixo de data nem códigos de cor |

## PedidoDePr

O formulário do "Abrir PR".

| Campo | Tipo | Regra |
|---|---|---|
| `titulo` | texto | obrigatório; sugestão = título da sessão |
| `descricao` | texto | sugestão = lista dos arquivos alterados |
| `destino` | texto | uma das branches remotas; sugestão em §Preferência |
| `branchNova` | texto ou vazio | preenchida quando a atual é protegida: `koda/<nome>` com sufixo `-2`, `-3`… se já existir |

Branches protegidas (exigem branch nova): a padrão do repositório, `main`, `master`, `devel`.

## Preferência de destino

`localStorage["koda.prBase.<dono/repo>"] = "<branch>"`, gravada a cada PR criado. Sugestão: preferência → `devel` se existir → branch padrão do repositório (FR-005).
