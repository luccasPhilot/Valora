## MODIFIED Requirements

### Requirement: Itens atrasados
Uma ocorrência pendente com data prevista anterior a hoje MUST entrar na projeção como se fosse hoje e MUST ser marcada `isOverdue`. Uma fatura vencida e não paga MUST entrar em hoje. Cada lançamento MUST trazer em `dueDate` a data original, prevista ou de vencimento, e a lista do Planejamento MUST mostrar essa data.

#### Scenario: Despesa prevista atrasada
- **WHEN** a despesa de `120000` prevista para o dia 5 continua pendente no dia 12
- **THEN** ela é subtraída em 12 e vem marcada como atrasada

#### Scenario: Fatura vencida
- **WHEN** uma fatura de `80000` venceu ontem e não está paga
- **THEN** ela é subtraída hoje

#### Scenario: Data mostrada no atrasado
- **WHEN** hoje é 12/11/2026 e uma fatura não paga venceu em 10/11/2026
- **THEN** o lançamento tem `date` `2026-11-12` e `dueDate` `2026-11-10`, e a tela mostra "10/11" com o selo "Atrasada"
