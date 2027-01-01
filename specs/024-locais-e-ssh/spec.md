# 024 · Sessões locais e SSH separadas, e terminal direto na máquina

**Branch**: `024-locais-e-ssh`

Pedido do dono: separar na barra lateral as sessões por SSH das locais e poder abrir um terminal na máquina
SSH, quando houver uma.

## Como é hoje

Projetos locais e remotos ficam na mesma lista; só uma etiqueta com o nome da máquina diferencia. O terminal
por SSH existe, mas só dentro de uma sessão que já está naquela máquina.

## Histórias e cenários

### 1. Ver o que é daqui e o que é de outra máquina (P1)
1. Com alguma máquina cadastrada, ou sessão de uma máquina já removida, a barra tem a seção **Neste
   computador** e uma seção por máquina, com o nome dela.
2. Cada seção mostra as sessões ativas primeiro e depois os projetos. Fixar, esconder, período, busca e filtro
   de agente continuam como antes.
3. Clicar no cabeçalho recolhe os projetos da seção, e o Koda lembra. Sessões ativas e terminais abertos
   continuam à vista.
4. Máquina sem sessão também aparece, para dar acesso ao terminal. Na busca, só aparece se tiver resultado.
5. Sem nenhuma máquina, a barra fica igual à de antes.

### 2. Abrir um terminal na máquina (P1)
1. O cabeçalho da máquina tem um botão que abre um terminal nela por SSH, na pasta pessoal, sem criar sessão.
2. O terminal ocupa a área principal e vira uma linha na seção da máquina. Trocar de tela não o encerra.
3. Dá para abrir mais de um por máquina e fechar cada um.
4. Máquina removida das Configurações não oferece terminal novo.

### 3. Começar uma sessão na máquina (P2)
1. O cabeçalho da máquina tem um botão de nova sessão, já com a máquina escolhida.

## Fora do escopo

Guardar os terminais entre aberturas do Koda e abrir terminal local sem sessão.
