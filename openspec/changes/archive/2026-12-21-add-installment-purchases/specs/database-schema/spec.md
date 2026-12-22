## ADDED Requirements

### Requirement: Data da compra da parcela
A tabela `transactions` MUST ter a coluna `purchase_date` (`date`, nula): o dia da compra no fuso de São Paulo, para as parcelas de cartão. A migration que cria a coluna MUST preenchê-la nas transações já gravadas a partir de `raw.creditCardMetadata.purchaseDate`, pela mesma regra da sincronização (só o dia, quando vier à meia-noite UTC; senão, o dia em São Paulo), e MUST deixá-la nula quando o `raw` não tiver a data.

#### Scenario: Histórico já gravado
- **WHEN** a migration roda e uma transação tem no `raw` o `purchaseDate` `2026-12-17T14:40:15.000Z`
- **THEN** a `purchase_date` dela fica `2026-12-17`

#### Scenario: Compra à noite
- **WHEN** o `purchaseDate` no `raw` é `2026-12-18T01:30:00.000Z`
- **THEN** a `purchase_date` fica `2026-12-17`, o dia em São Paulo

#### Scenario: Só o dia
- **WHEN** o `purchaseDate` no `raw` é `2026-06-23T00:00:00.000Z`
- **THEN** a `purchase_date` fica `2026-06-23`

#### Scenario: Sem data no raw
- **WHEN** a transação não tem `creditCardMetadata.purchaseDate` no `raw`
- **THEN** a `purchase_date` fica nula
