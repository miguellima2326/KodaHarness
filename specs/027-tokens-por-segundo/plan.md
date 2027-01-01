# Plano

Medido com os agentes de verdade:

- Claude: `message_start` e `message_delta` (com `usage.output_tokens`) marcam cada mensagem.
- OpenCode: `outputTokens` da resposta do `session/prompt` vale para o turno inteiro; a ferramenta avisa `in_progress` ao começar.
- Antigravity: `output_tokens` inclui o raciocínio, que é descontado.

Regras em `src/ritmo-logic.ts` (puro, testado). `Session.ritmo` é do turno em andamento e não vai para o disco;
o resultado fica em `Gasto.velocidade`.
