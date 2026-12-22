# Checklist de qualidade da especificação: agentes em outra máquina (SSH)

**Objetivo**: validar se a especificação está completa e clara antes do planejamento
**Criado em**: 2026-12-22
**Feature**: [spec.md](../spec.md)

## Qualidade do conteúdo

- [x] Sem detalhes de implementação (linguagens, frameworks, APIs)
- [x] Focada no valor para quem usa e na necessidade
- [x] Escrita para quem não é técnico
- [x] Todas as seções obrigatórias preenchidas

## Completude dos requisitos

- [x] Nenhum marcador [NEEDS CLARIFICATION] sobrando
- [x] Requisitos testáveis e sem ambiguidade
- [x] Critérios de sucesso mensuráveis
- [x] Critérios de sucesso sem detalhes de tecnologia
- [x] Todos os cenários de aceitação definidos
- [x] Casos de borda identificados
- [x] Escopo bem delimitado
- [x] Dependências e premissas identificadas

## Prontidão da feature

- [x] Todo requisito funcional tem critério de aceitação claro
- [x] Os cenários cobrem os fluxos principais
- [x] A feature atende aos resultados mensuráveis dos critérios de sucesso
- [x] Nenhum detalhe de implementação vazou para a especificação

## Notas

- Validação 1: aprovada. "SSH" aparece por ser o nome do acesso que a pessoa já usa (é o pedido), não uma escolha de implementação.
- Decisões tomadas por padrão razoável, sem perguntar: máquina remota só Linux nesta versão; queda de conexão encerra o agente e a retomada usa o histórico do próprio agente; instalar/logar agentes na máquina remota fica para o item 4.
- O PC da 3060 estava desligado quando a spec foi escrita (sem resposta na rede local nem na VPN); a implementação vai precisar dele ligado para os testes.
