## ADDED Requirements

### Requirement: Data da compra gravada
O `PluggyClient` MUST ler `creditCardMetadata.purchaseDate`, validado com Zod como opcional, e convertê-lo para o dia em São Paulo. Quando ele vier à meia-noite UTC exata, é só o dia, sem hora, e MUST valer o dia escrito, sem converter de fuso. A sincronização MUST gravar esse dia em `transactions.purchase_date` ao inserir e ao atualizar uma transação do Open Finance, e MUST gravar nulo quando o Pluggy não mandar a data. Uma data inválida MUST virar nula, sem impedir a gravação da transação.

#### Scenario: Parcela com data da compra
- **WHEN** o Pluggy devolve a parcela 2 de 3 com `date` `2026-10-02` e `purchaseDate` `2026-09-01T11:45:55.000Z`
- **THEN** a transação é gravada com `date` `2026-10-02` e `purchase_date` `2026-09-01`

#### Scenario: Parcelas da mesma compra com e sem hora
- **WHEN** a parcela 1 vem com `purchaseDate` `2026-06-23T00:00:00.000Z` e a parcela 3 com `2026-06-23T13:42:52.000Z`
- **THEN** as duas são gravadas com `purchase_date` `2026-06-23`

#### Scenario: Sem metadados de cartão
- **WHEN** a transação é de conta corrente e não tem `creditCardMetadata`
- **THEN** a transação é gravada com `purchase_date` nula

#### Scenario: Data inválida
- **WHEN** o `purchaseDate` vem como texto que não é data
- **THEN** a transação é gravada com `purchase_date` nula
