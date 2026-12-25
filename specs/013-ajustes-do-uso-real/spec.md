# Especificação: ajustes do uso real (v0.2.1)

**Branch da feature**: `013-ajustes-do-uso-real`

**Criada em**: 2026-12-23

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: lista de 10 pontos anotados pelo Miguel ao usar o Koda no trabalho (Windows), em 2026-12-22. Esta spec agrupa tudo na versão 0.2.1.

**Verificado ao vivo com o Claude (stream-json)**: `/clear` emite `conversation_reset` e um novo `init` com outro `session_id`, e o agente deixa de lembrar a conversa; imagem em base64 no conteúdo da mensagem funciona; duas mensagens enviadas seguidas são respondidas em ordem (o próprio Claude enfileira).

## Cenários de uso e testes *(obrigatório)*

### História 1: Comandos de barra funcionam (Prioridade: P1)

Hoje `/clear` não faz nada. O Koda passa a tratar a resposta dos comandos locais do Claude:

1. **Dado** `/clear`, **então** a conversa na tela é limpa, com um aviso "Conversa limpa", e a sessão segue com o novo `session_id`.
2. **Dado** um comando local que responde com texto (`/cost`, `/context`, `/help`…), **então** a resposta aparece como aviso na conversa em vez de sumir.
3. **Dado** `/compact`, **então** continua como hoje (aviso de compactação).

**Teste independente**: enviar "guarde ABACAXI", depois `/clear`: a tela esvazia e "qual palavra?" volta "nenhuma".

---

### História 2: Fila de mensagens e rascunho que não se perde (Prioridade: P1)

1. **Dado** que o agente está trabalhando, **então** a caixa continua liberada: Enter envia, a mensagem aparece na conversa marcada "na fila" até o agente começar a responder, e o botão de parar continua disponível.
2. **Dado** que a pessoa digitou e trocou de sessão, **então** ao voltar o texto continua lá (rascunho guardado por sessão, inclusive anexos e textos colados).
3. Enviar a mensagem limpa o rascunho.

**Teste independente**: digitar "olá", abrir outra sessão, voltar: "olá" está lá. Com o agente trabalhando, enviar duas mensagens: as duas aparecem e são respondidas em ordem.

---

### História 3: Anexar imagens e arquivos (Prioridade: P1)

1. **Arrastar arquivos do computador para dentro do Koda** (gerenciador de arquivos do Windows/Linux → qualquer parte da janela da sessão): ao arrastar, a janela mostra uma área "Solte para enviar ao agente"; ao soltar, os arquivos entram como anexos da mensagem em preparo (vários de uma vez). Também dá para **colar** (Ctrl+V) uma imagem/print e usar o botão de **clipe** para escolher arquivos.
2. Imagens aparecem como miniatura removível acima da caixa e vão ao agente como imagem (Claude). Outros agentes que não recebem imagem: a imagem é salva numa pasta temporária e o caminho vai no texto.
3. Arquivos de texto/código/PDF: aparecem como etiqueta com o nome acima da caixa (removível) e o caminho completo vai no texto (`@caminho`), sem copiar o conteúdo; uma pasta arrastada também vira etiqueta com o caminho dela. O agente lê o arquivo pelo caminho, como no CLI.
4. Na conversa, a mensagem enviada mostra as miniaturas e os nomes dos arquivos.

**Teste independente**: arrastar um `.md` do gerenciador de arquivos para o Koda e perguntar "o que diz esse arquivo?": o agente lê e responde. Colar um print vermelho e perguntar a cor: o agente responde "vermelho".

---

### História 4: Texto colado grande abreviado, como no CLI (Prioridade: P2)

1. **Dado** que a pessoa cola um texto de 5 linhas ou mais (ou 500+ caracteres), **então** a caixa mostra uma etiqueta "[Texto colado · 120 linhas]" em vez do texto; o texto inteiro é enviado ao agente. Clicar na etiqueta abre o texto para editar; um × remove.
2. **Dado** uma mensagem longa na conversa (a da pessoa), **então** ela aparece cortada nas primeiras linhas, com "Mostrar tudo / Mostrar menos".

---

### História 5: Renomear e colorir a sessão (Prioridade: P2)

1. **Renomear**: duplo clique no título (cabeçalho ou lista) ou "Renomear" no menu da sessão; Enter salva, Esc cancela. O nome é guardado e sobrevive a reiniciar o Koda. Vazio volta ao título automático.
2. **Cor escolhida**: no menu da sessão, uma paleta de 8 cores (e "sem cor"). A cor aparece na barra da sessão na lista e na bolinha do cabeçalho. Guardada com o nome.

---

### História 6: Selecionar já copia (Prioridade: P3)

Ao soltar o mouse com texto selecionado na conversa, o texto é copiado e um aviso breve "Copiado" aparece. Opção em Configurações ("Copiar ao selecionar"), **ligada por padrão**; não age dentro de campos de texto nem do terminal.

---

### História 7: Ícone flutuante "o que está rodando" (Prioridade: P2)

Um **ícone do Koda solto na tela**, por cima dos outros programas, ligado por um botão no topo da barra lateral (ou Ctrl+Shift+O) e lembrado entre aberturas:

- **arrastar** move o ícone para qualquer lugar da tela;
- **clicar** abre (ou fecha) uma telinha, sem precisar abrir o Koda, que mostra o estado de cada sessão:
  - **Aprovar** (com o comando ou arquivo) e **Responder** (com a pergunta), no topo e em destaque;
  - **Deu erro**;
  - **Trabalhando** (ex.: "rodando `npm test`", "2 na fila", "preparando o worktree");
  - **Terminou** e você ainda não viu (some quando você abre a sessão);
- o ícone mostra um número: em âmbar, **quantas esperam você**; senão, quantas estão na telinha;
- clicar numa linha da telinha traz o Koda para a sessão.

O Koda precisa estar aberto (pode estar minimizado). No Linux com Wayland o sistema não deixa um programa ficar por cima nem escolher a posição sozinho; no Windows funciona completo. Fora desta spec: servidores/terminais e tarefas em segundo plano.

*Pedido do Miguel em 2026-12-23, durante a implementação.*

### Casos de borda

- `/clear` com a sessão ocupada: aplica quando o evento chegar; mensagens na fila não somem.
- Imagem muito grande (>5 MB) ou formato que não seja PNG/JPG/GIF/WebP: aviso claro e não anexa.
- Colar texto com menos de 5 linhas: cola normal.
- Renomear com nome repetido: permitido.
- Fechar a janela principal: o ícone e a telinha fecham junto.
- Sessão encerrada some do painel.

## Requisitos *(obrigatório)*

- **FR-001**: Tratar `conversation_reset` e `commands_changed`; texto de resultado de comandos locais vira aviso.
- **FR-002**: Compor e enviar com o agente ocupado; marcar a mensagem "na fila" até o primeiro retorno do agente.
- **FR-003**: Rascunho por sessão (texto, anexos, colados), em memória durante o uso e em `localStorage` entre aberturas.
- **FR-004**: Anexos por colar, arrastar e clipe; imagem como bloco `image` base64 no Claude, e como arquivo temporário + caminho nos demais motores.
- **FR-005**: Colar grande vira etiqueta; mensagem longa da pessoa vira bloco recolhido.
- **FR-006**: Nome e cor por sessão guardados em `koda.sessoes` (local), sem tocar no histórico do agente.
- **FR-007**: Copiar ao selecionar, configurável.
- **FR-008**: Janelas Tauri secundárias (ícone e telinha), sempre por cima, que recebem o estado por eventos do app principal.
- **FR-009**: Funciona em Linux e Windows; testes puros para as regras (fila, colar, nomes, estado do painel).
- **FR-010**: Com a conversa na tela, digitar ou colar vai para a caixa de mensagem sem clicar nela, inclusive ao voltar para a janela. Campos, terminal, janelas abertas, texto selecionado e os números dos pedidos (019) ficam como estão.

## Critérios de sucesso

- **SC-001**: `/clear` esvazia a conversa e o agente não lembra o que veio antes.
- **SC-002**: Duas mensagens enviadas seguidas com o agente ocupado são respondidas em ordem, sem esperar liberar a caixa.
- **SC-003**: Trocar de sessão e voltar nunca perde o que foi digitado.
- **SC-004**: Um print colado chega ao agente e ele descreve o conteúdo.
- **SC-005**: O painel flutuante mostra a sessão trabalhando em até 1 segundo.
