## ADDED Requirements

### Requirement: Valor pago a partir do extrato do cartão
O valor pago de uma fatura, usado na situação e na resposta de `GET /api/v1/credit-card-bills`, MUST ser o maior entre o informado pelo Pluggy (`credit_card_bills.paid_cents`) e a soma dos pagamentos do extrato do próprio cartão no ciclo da fatura. Pagamento do extrato é uma transação do cartão com valor positivo na categoria padrão "Pagamento de fatura", pendente ou lançada, vinda do Open Finance ou manual. O ciclo MUST começar no dia seguinte ao fechamento da fatura e terminar, inclusive, no próximo fechamento posterior entre as faturas do mesmo cartão; sem fechamento posterior, o ciclo não tem fim. Fatura sem data de fechamento MUST usar só o valor informado pelo Pluggy. O cálculo MUST ser feito na leitura, sem alterar `paid_cents`.

#### Scenario: Conector que não informa o pagamento
- **WHEN** a fatura de `100000` fechou em 03/10/2026, vence em 10/10/2026, `paid_cents` é `0` e o extrato do cartão tem um pagamento pendente de `100000` em 10/10/2026
- **THEN** a fatura tem `paidCents` `100000` e situação `paid`, e `paid_cents` continua `0` no banco

#### Scenario: Pagamento informado e no extrato
- **WHEN** `paid_cents` é `100000` e o extrato do cartão tem o mesmo pagamento de `100000` no ciclo
- **THEN** a fatura tem `paidCents` `100000`, sem somar os dois

#### Scenario: Pago em duas partes
- **WHEN** a fatura é de `100000` e o ciclo tem pagamentos de `60000` e `40000`
- **THEN** a situação é `paid`

#### Scenario: Pagamento parcial no extrato
- **WHEN** a fatura é de `100000`, venceu ontem, `paid_cents` é `0` e o ciclo tem um pagamento de `30000`
- **THEN** a fatura tem `paidCents` `30000` e situação `overdue`

#### Scenario: Pagamento até o dia do fechamento
- **WHEN** a fatura fechou em 03/10/2026 e o único pagamento do cartão é de 03/10/2026 ou de antes
- **THEN** ele não conta para essa fatura

#### Scenario: Pagamento do ciclo seguinte
- **WHEN** o cartão tem faturas fechadas em 03/10/2026 e 03/11/2026 e há um pagamento em 10/11/2026
- **THEN** o pagamento conta só para a fatura fechada em 03/11/2026

#### Scenario: Fatura sem fechamento
- **WHEN** a fatura não tem data de fechamento, `paid_cents` é `0` e há um pagamento no extrato
- **THEN** a fatura tem `paidCents` `0`

#### Scenario: Entrada que não é pagamento
- **WHEN** o ciclo tem um estorno no cartão em outra categoria, um pagamento de outro cartão e a saída na conta corrente
- **THEN** nenhum deles conta para a fatura

#### Scenario: Pagamento lançado à mão
- **WHEN** o ciclo tem uma transação manual no cartão, positiva, na categoria "Pagamento de fatura"
- **THEN** ela conta no valor pago

#### Scenario: Fatura em aberto volta a aparecer
- **WHEN** hoje é 20/10/2026, a última fatura gravada venceu em 10/10/2026, foi paga só pelo extrato do cartão e o cartão tem saldo de `250000`
- **THEN** a fatura atual vale `250000`, com vencimento estimado em 10/11/2026 e situação `open`

#### Scenario: Projeção do mês
- **WHEN** a única fatura vencida do cartão foi paga só pelo extrato do cartão
- **THEN** ela não entra em `GET /api/v1/projection` como fatura atrasada
