# Plano: perguntas com opções

- Verificado ao vivo com o Claude (stream-json, `--permission-prompt-tool stdio`): `AskUserQuestion` chega como `can_use_tool`; responder `allow` com `updatedInput = { ...input, answers: { "<pergunta>": "<opção>" } }` e várias opções unidas por ", ". O Claude recebeu: "Qual cor?"="Verde", "Quais frutas?"="Maçã, Pera".
- Regras puras em `src/pergunta-logic.ts`; cartão `QuestionCard` em `Message.tsx` no lugar do cartão de permissão quando a ferramenta é `AskUserQuestion`.
- `answer()` do app recebe as respostas e as põe no input antes de mandar ao adaptador; o item guarda `respostas` para o resumo.
- Pular = negar com "O usuário preferiu não responder a estas perguntas."
- Na comparação, a coluna mostra "Responder" (abre a sessão) em vez de Permitir.
