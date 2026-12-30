## ADDED Requirements

### Requirement: Campos de rentabilidade do investimento
A tabela `investments` MUST ter as colunas `applied_cents`, `gross_cents`, `income_tax_cents` e `iof_cents` (centavos em `bigint`), `indexer` (`text`), `indexer_percent`, `fixed_annual_percent` e `last_twelve_months_percent` (`numeric`), `purchase_date` e `due_date` (`date`), `issuer_name` (`text`) e `pays_coupon` (`boolean`), todas com nulo permitido. `applied_cents`, quando preenchido, MUST ser maior que zero (`CHECK`). A tabela `investment_snapshots` MUST ter `applied_cents`, `gross_cents` e `unit_price` (`numeric`), com nulo permitido. A migration MUST preencher as posições do Open Finance já gravadas a partir do `raw`, com o mesmo resultado da sincronização, MUST NOT falhar por um valor do `raw` em formato inesperado e MUST NOT alterar as fotos antigas. Quando o saldo do `raw` não é o saldo guardado (banco com valores mantidos), o bruto, o IR e o IOF MUST ficar nulos.

#### Scenario: Posição já gravada
- **WHEN** a migration roda num banco com um CDB cujo `raw` tem `"amountOriginal": 9000`, `"rate": 108` e `"rateType": "CDI"`
- **THEN** a linha passa a ter `applied_cents` `900000`, `indexer_percent` `108` e `indexer` `CDI`

#### Scenario: Valor aplicado zero no raw
- **WHEN** o `raw` tem `"amountOriginal": 0`
- **THEN** `applied_cents` fica nulo

#### Scenario: Raw em formato inesperado
- **WHEN** o `raw` de uma linha tem `"dueDate": "a definir"` ou `"rate": "108%"`
- **THEN** a migration termina com sucesso e essas colunas ficam nulas nessa linha

#### Scenario: Banco com valores mantidos
- **WHEN** a posição guarda `990000` e o `raw` dela já veio como resgatado, com `"balance": 0`, `"amount": 0`, `"amountOriginal": 9000` e `"rate": 108`
- **THEN** o valor aplicado, a taxa e as datas são preenchidos, e bruto, IR e IOF ficam nulos

#### Scenario: Fotos antigas
- **WHEN** a migration roda num banco com fotos já gravadas
- **THEN** as fotos continuam com o mesmo saldo e com as colunas novas nulas

#### Scenario: Valor aplicado inválido
- **WHEN** uma linha tenta gravar `applied_cents` `0`
- **THEN** o banco recusa

### Requirement: Tabela de índices de mercado
O banco MUST ter a tabela `market_indices` com `code` (`CDI`, `SELIC` ou `IPCA`, por `CHECK`), `date` (o dia útil, ou o dia 1 do mês no IPCA) e `percent` (`numeric`, a variação do período em percentual), com chave primária (`code`, `date`).

#### Scenario: Índice repetido
- **WHEN** duas linhas do `CDI` são gravadas para a mesma data
- **THEN** o banco mantém uma só

#### Scenario: Código desconhecido
- **WHEN** uma linha tenta gravar o código `IGPM`
- **THEN** o banco recusa
