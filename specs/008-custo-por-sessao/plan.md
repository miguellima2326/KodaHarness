# Plano: tokens e custo por sessão

## O que foi verificado com os agentes reais

- **Claude** (3 turnos no mesmo processo): `usage` do `result` é do turno; `total_cost_usd` e `modelUsage` são **acumulados pelo processo** (saída 3 → 61 → 64 = 3 + 58 + 3). Soma do custo = diferença para o último acumulado; zera quando o processo reinicia (`onStarted`). `modelUsage[m].contextWindow` dá a janela; `apiKeySource: "none"` indica assinatura.
- **/compact** funciona pelo stream-json e manda `compact_boundary` com `post_tokens`; o resultado do turno de compactação traz a conversa antiga, então o contexto usa o `post_tokens`.
- **Codex**: `token_count.info` no histórico (`total_token_usage`, `last_token_usage`, `model_context_window`); o arquivo da sessão termina com o id dela. Lido no fim de cada turno (só local).
- **ACP (OpenCode/Codex adaptador)**: `usage_update` (`used`, `size`, `cost` acumulado) e `usage` na resposta do prompt, conforme o protocolo. **Não verificado ao vivo**: o OpenCode grátis estava no limite e o `codex-acp` não está instalado aqui.

## Decisões

- Sem tabela de preços: custo só quando o agente informa.
- Gasto guardado por id do agente (`koda.gastos`), para as sessões do Claude (que vêm do histórico) manterem o total ao reabrir.
- Registro diário (`koda.registro`, 90 dias) recebe só a diferença a cada atualização.
