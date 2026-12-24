# 017 · Koda no celular

**Branch**: `017-pagina-celular` · **Status**: aprovada pelo dono (PR #57); sessões em Sem travas só para ler e interromper

Pedido: acessar o Koda pelo celular, com todos os agentes, "com atenção e pensando bem".
Decidido com o dono: VPN que não seja o Tailscale; ver, responder e aprovar; entrada por QR code
com aprovação no PC.

## Histórias e cenários

### 1. Ligar e parear (P1)
1. Em Configurações > Celular, a pessoa liga o acesso e escolhe em qual rede o Koda atende.
2. O Koda mostra um QR code. O celular abre a página e o PC pergunta se aceita aquele aparelho,
   mostrando o nome dele e um número que também aparece no celular.
3. Aceito, o aparelho entra sozinho das próximas vezes, até ser removido.

### 2. Acompanhar (P1)
A página lista as sessões ativas e recentes, com o estado de cada uma, e abre a conversa,
atualizada ao vivo. Serve para os quatro agentes.

### 3. Responder e aprovar (P1)
Mandar mensagem (entra na fila se o agente estiver ocupado), responder perguntas com opções,
aprovar ou negar uma ação vendo o que ela faz, e interromper. O que é feito no celular aparece
no PC e vice-versa; um pedido já respondido não pode ser respondido de novo.

### Casos de borda
- Koda fechado, PC dormindo ou VPN caída: a página avisa que está sem conexão e não finge enviar.
- Endereço da VPN mudou ou sumiu: o acesso não passa para outra rede sozinho; o Koda avisa.
- Aparelho removido: perde o acesso na hora, inclusive com a página aberta.

## Requisitos

### Funcionais
- **FR-001** Acesso desligado por padrão; desligar derruba as conexões na hora.
- **FR-002** Atender só no endereço da rede escolhida, nunca em todas. Funcionar com qualquer VPN.
- **FR-003** Rede que não é VPN (Wi-Fi) mostra aviso: o tráfego vai sem criptografia.
- **FR-004** Código do QR vale uma vez e por 5 minutos; todo aparelho novo é aprovado no PC.
- **FR-005** Cada aparelho tem credencial própria, listada e removível no PC.
- **FR-006** O Koda mostra quando há celular conectado e registra o que cada um enviou ou aprovou.
- **FR-007** Aprovar pelo celular vale só para aquela vez (sem "sempre permitir").

### Fora do alcance do celular, na primeira versão
Terminal, arquivos, git, configurações, criar ou apagar sessão, trocar modelo ou modo de permissão,
anexos.

### Segurança
- A conversa mostrada é conteúdo não confiável: exibida como texto, sem executar HTML.
- A página só aceita pedidos vindos dela mesma (conferir `Host` e `Origin`; cookie `HttpOnly`
  e `SameSite=Strict`).
- Tentativas de pareamento com código errado são limitadas.
- Nada passa por servidor do Koda na internet.

## Ponto a confirmar

Sessão em modo **Sem travas**: uma mensagem do celular faria o agente executar qualquer coisa sem
pedir. Proposta: no celular ela fica só para leitura e interrupção.

## Como saber que deu certo
- Parear um celular leva menos de 1 minuto.
- Um pedido de permissão aparece no celular em até 2 segundos.
- Sem parear, nenhum dado de sessão é entregue.
- Com o acesso desligado, nenhuma porta fica aberta e o consumo do Koda não muda.

## Premissas e limites
- O Koda precisa estar aberto e o PC ligado.
- A VPN é instalada e logada pela pessoa; o Koda não instala nem configura VPN.
- Sem notificação com a página fechada: o navegador exigiria HTTPS. Fica para depois.

## Desenho (a detalhar no plano)
As conversas vivem na interface do app. O Rust serve a página e repassa: o app publica o estado,
o celular recebe ao vivo, e os comandos voltam para as mesmas funções que o app já usa.
