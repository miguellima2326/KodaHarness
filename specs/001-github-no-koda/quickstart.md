# Guia de validação: GitHub dentro do Koda

## Pré-requisitos

- `gh` instalado e logado (`gh auth status`), `git` com `user.name`/`user.email`.
- Um repositório de teste no GitHub com as branches `main` e `devel` (pode ser privado).
- `pnpm tauri dev` rodando.

## Testes automáticos

```bash
pnpm test     # lógica pura: nomes de branch, destino sugerido, resumo de checks, limpeza de log
pnpm build    # tipos + interface
```

## Cenários manuais

1. **Abrir PR da devel (História 1, cenário 1)**: sessão na `devel` do repositório de teste; peça ao agente para criar um arquivo. No painel de alterações, clique em **Abrir PR**, confira as sugestões e confirme.
   *Esperado*: branch `koda/<nome>` criada, PR para `devel` aberto, link na tela; no GitHub, autor do commit = sua identidade, mensagem sem `Co-Authored-By`.
2. **Reaproveitar PR (cenário 3)**: altere mais um arquivo na mesma sessão e clique de novo em Abrir PR.
   *Esperado*: o mesmo PR recebe o commit novo; nenhum PR duplicado.
3. **Status (História 2)**: com o PR aberto, deixe o painel aberto enquanto a esteira roda.
   *Esperado*: "rodando" vira ✅ ou ❌ em até 1 minuto; clicar abre o PR no navegador.
4. **Falha para o agente (História 3)**: faça a esteira falhar de propósito (ex.: erro de tipo) e clique em **Enviar falha ao agente**.
   *Esperado*: a sessão recebe uma mensagem com o nome da verificação, o passo e o fim do log.
5. **Sem login (caso de borda)**: `GH_CONFIG_DIR=$(mktemp -d) pnpm tauri dev`.
   *Esperado*: o painel explica que falta entrar no GitHub; diff, comentários e commit continuam funcionando.
6. **Sem internet (SC-005)**: desligue a rede e clique em Abrir PR.
   *Esperado*: erro legível; `git log` mostra o commit local intacto.
