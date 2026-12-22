## ADDED Requirements

### Requirement: Fatura quitada com estorno
Uma fatura com valor pago menor que o total MUST contar como paga, com `paidCents` igual ao total, quando o valor pago mais os estornos do ciclo somar exatamente o total. Estorno é uma transação do próprio cartão com valor positivo numa categoria de despesa, pendente ou lançada, vinda do Open Finance ou manual. Só MUST contar o estorno com data do dia seguinte ao fechamento até o último pagamento do extrato do cartão no ciclo, inclusive. Sem pagamento no extrato do cartão no ciclo, ou com soma diferente do total, o estorno MUST NOT mudar o valor pago nem a situação. O cálculo MUST ser feito na leitura, sem alterar `paid_cents`.

#### Scenario: Estorno completa o pagamento
- **WHEN** a fatura de `150893` fechou em 11/08/2026, o cartão tem um estorno de `5548` em 13/08/2026 e um pagamento de `145345` em 18/08/2026
- **THEN** a fatura tem `paidCents` `150893` e situação `paid`

#### Scenario: Dois estornos completam o pagamento
- **WHEN** a fatura é de `100000` e o ciclo tem estornos de `3000` e `2000` e, depois deles, um pagamento de `95000`
- **THEN** a situação é `paid`

#### Scenario: Diferença que não fecha
- **WHEN** a fatura de `100000` venceu ontem e o ciclo tem um estorno de `3000` e, depois dele, um pagamento de `95000`
- **THEN** a fatura tem `paidCents` `95000` e situação `overdue`

#### Scenario: Estorno maior que a diferença
- **WHEN** a fatura de `100000` venceu ontem e o ciclo tem um estorno de `8000` e, depois dele, um pagamento de `95000`
- **THEN** a fatura tem `paidCents` `95000` e situação `overdue`

#### Scenario: Total pago inteiro apesar do estorno
- **WHEN** a fatura é de `100000` e o ciclo tem um estorno de `5000` e um pagamento de `100000`
- **THEN** a fatura tem `paidCents` `100000`, sem somar o estorno

#### Scenario: Estorno sem pagamento
- **WHEN** a fatura é de `5000`, ainda não venceu, e o ciclo tem só um estorno de `5000`
- **THEN** a fatura tem `paidCents` `0` e situação `open`

#### Scenario: Estorno até o dia do fechamento
- **WHEN** a fatura de `100000` fechou em 11/08/2026, há um estorno de `5000` em 11/08/2026 e um pagamento de `95000` em 18/08/2026
- **THEN** o estorno não conta, e a fatura tem `paidCents` `95000`

#### Scenario: Outro estorno depois do pagamento
- **WHEN** uma fatura foi quitada por um estorno e um pagamento, e chega outro estorno no mesmo ciclo, com data posterior ao pagamento
- **THEN** a fatura continua `paid`

#### Scenario: Entrada fora das categorias de despesa
- **WHEN** a entrada que fecharia a diferença está sem categoria ou numa categoria de receita
- **THEN** ela não conta para a fatura

#### Scenario: Compra parcelada quitada
- **WHEN** a única fatura não paga de uma compra parcelada passa a paga por um estorno
- **THEN** a compra aparece como `finished` em `GET /api/v1/installment-purchases`

## MODIFIED Requirements

### Requirement: Valor pago a partir do extrato do cartão
O valor pago de uma fatura, usado na situação e na resposta de `GET /api/v1/credit-card-bills`, MUST ser o maior entre o informado pelo Pluggy (`credit_card_bills.paid_cents`), a soma dos pagamentos do extrato do próprio cartão no ciclo da fatura e o débito reconhecido na conta do mesmo banco. O estorno MUST NOT ser somado ao valor pago, exceto quando quita a fatura (veja "Fatura quitada com estorno"). Pagamento do extrato é uma transação do cartão com valor positivo na categoria padrão "Pagamento de fatura" ou "Transferência entre contas", pendente ou lançada, vinda do Open Finance ou manual. O ciclo MUST começar no dia seguinte ao fechamento da fatura e terminar, inclusive, no próximo fechamento posterior entre as faturas do mesmo cartão; sem fechamento posterior, o ciclo não tem fim. Fatura sem data de fechamento MUST usar só o valor informado pelo Pluggy. O cálculo MUST ser feito na leitura, sem alterar `paid_cents`.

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
- **WHEN** a fatura não tem pagamento, e o ciclo tem um estorno no cartão em outra categoria e um pagamento no extrato de outro cartão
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

#### Scenario: Pagamento classificado como transferência
- **WHEN** a fatura de `100000` fechou em 03/10/2026 e o extrato do cartão tem uma entrada de `100000` em 10/10/2026 na categoria "Transferência entre contas"
- **THEN** a fatura tem `paidCents` `100000` e situação `paid`
