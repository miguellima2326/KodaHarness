# Modelo de dados (Fase 1)

## SituacaoAgente
| Campo | Tipo | Regra |
|---|---|---|
| `engine` | EngineId | |
| `estado` | `"nao-instalado" \| "falta-adaptador" \| "falta-entrar" \| "pronto"` | regras em research §1 |
| `detalhe` | texto | ex.: "conta ChatGPT", "sem conta: modelos grátis", "login no primeiro uso" |
| `versao` | texto ou vazio | |
| `verificadoEm` | data | |

## Receita
| Campo | Tipo |
|---|---|
| `instalar` | comando por sistema (`unix`, `windows`) |
| `precisa` | `"npm"` ou vazio |
| `entrar` | comando, ou null quando não há login (nunca: todos têm) |
| `entrarOpcional` | booleano (OpenCode) |
| `docs` | link oficial |

## ServidorMcp
| Campo | Tipo | Regra |
|---|---|---|
| `nome` | texto | obrigatório, sem espaços |
| `tipo` | `"comando" \| "web"` | |
| `destino` | texto | comando com argumentos ou URL |
| `estado` | texto ou vazio | como o agente informa |
| `tom` | `ok \| warn \| bad \| idle` | |

## NovoServidorMcp
`{ nome, tipo, comando: string[] | url, env: Record<string,string> }` → argumentos do `add` de cada agente (research §3).
