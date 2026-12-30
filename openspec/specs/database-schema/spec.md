# database-schema Specification

## Purpose
Schema do PostgreSQL do Valora: migrations versionadas, tabelas da v1 e as regras que o banco garante (dinheiro em centavos, unicidade pelo id do Pluggy, valores permitidos, fotos diárias, orçamento por mês e datas no fuso de São Paulo).
## Requirements
### Requirement: Migrations versionadas e automáticas
O schema do banco MUST ser criado por migrations SQL versionadas no repositório e aplicadas automaticamente quando a API inicia. Aplicar as migrations num banco já atualizado MUST NOT alterar nada.

#### Scenario: Banco vazio
- **WHEN** a API inicia apontando para um banco vazio
- **THEN** todas as tabelas da v1 são criadas antes de a API aceitar requisições

#### Scenario: Banco já atualizado
- **WHEN** a API reinicia sem migrations novas
- **THEN** nenhuma tabela, coluna ou dado é alterado

### Requirement: Tabelas da v1
O banco MUST ter as tabelas `connections`, `accounts`, `balance_snapshots`, `transactions`, `categories`, `category_rules`, `pluggy_category_mappings`, `budgets`, `investments`, `investment_snapshots` e `sync_runs`, com as colunas descritas em `docs/04-modelo-de-dados.md`, incluindo `transactions.source`, `transactions.possible_duplicate_of_id` e o tipo de conta `cash`.

#### Scenario: Estrutura criada
- **WHEN** as migrations terminam num banco vazio
- **THEN** as onze tabelas existem com as colunas, chaves estrangeiras e índices do modelo de dados

### Requirement: Dinheiro em centavos inteiros
Toda coluna de valor em dinheiro MUST ser `bigint` e ter o sufixo `_cents`. O código da API MUST representar esses valores como inteiros e rejeitar valores com casas decimais antes de gravar.

#### Scenario: Valor com casas decimais
- **WHEN** o código tenta gravar `amount_cents = 89.9`
- **THEN** a gravação é rejeitada com um erro de validação

#### Scenario: Valor negativo
- **WHEN** uma transação de saída é gravada com `amount_cents = -8990`
- **THEN** o valor é aceito e lido de volta como `-8990`

### Requirement: Unicidade pelo id do Pluggy
Cada coluna `pluggy_*_id` MUST ser única quando preenchida e MUST aceitar nulo em mais de uma linha (conta "Dinheiro" e transações manuais).

#### Scenario: Id do Pluggy repetido
- **WHEN** duas transações são gravadas com o mesmo `pluggy_transaction_id`
- **THEN** a segunda gravação é rejeitada pelo banco

#### Scenario: Várias transações manuais
- **WHEN** duas transações manuais são gravadas com `pluggy_transaction_id` nulo
- **THEN** as duas são aceitas

### Requirement: Valores permitidos
Colunas com um conjunto fechado de valores (`type`, `status`, `kind`, `source`, `category_source`, `match_type`, `trigger`) MUST ser restringidas no banco, e um valor fora do conjunto MUST ser rejeitado.

#### Scenario: Status desconhecido
- **WHEN** uma transação é gravada com `status = 'cancelled'`
- **THEN** o banco rejeita a gravação

### Requirement: Uma foto por dia
`balance_snapshots` e `investment_snapshots` MUST ter no máximo uma linha por conta (ou investimento) por dia.

#### Scenario: Segunda foto no mesmo dia
- **WHEN** uma segunda foto do mesmo dia é gravada para a mesma conta
- **THEN** a gravação atualiza o valor existente em vez de criar outra linha

### Requirement: Orçamento por mês
`budgets` MUST ter no máximo um orçamento por categoria e mês, e `month` MUST ser sempre o dia 1.

#### Scenario: Mês fora do padrão
- **WHEN** um orçamento é gravado com `month = 2026-11-15`
- **THEN** o banco rejeita a gravação

### Requirement: Datas no fuso de São Paulo
O "dia de hoje" usado pela API e pelo front MUST ser calculado no fuso `America/Sao_Paulo`, seja qual for o fuso do servidor ou do aparelho.

#### Scenario: Servidor em UTC perto da meia-noite
- **WHEN** são 01:00 de 4 de novembro em UTC (22:00 de 3 de novembro em São Paulo)
- **THEN** o utilitário de data retorna 3 de novembro como hoje

### Requirement: Subtipo do investimento
A tabela `investments` MUST ter a coluna `subtype` (`text`, nula permitida). A migration MUST preencher as linhas já existentes com o valor de `raw->>'subtype'` quando houver.

#### Scenario: Linha antiga preenchida
- **WHEN** a migration roda num banco com um investimento cujo `raw` tem `"subtype": "CDB"`
- **THEN** a linha passa a ter `subtype` `CDB`

#### Scenario: Linha sem subtipo no raw
- **WHEN** o `raw` não tem `subtype`
- **THEN** a coluna fica nula

### Requirement: Vínculos das metas
O banco MUST ter a tabela `goal_links` com `id`, `goal_id` (chave estrangeira para `goals`, `ON DELETE CASCADE`), `account_id` (para `accounts`, `ON DELETE CASCADE`), `investment_id` (para `investments`, `ON DELETE CASCADE`) e `created_at`. Exatamente uma entre `account_id` e `investment_id` MUST estar preenchida (`CHECK`). Um mesmo item MUST NOT aparecer duas vezes na mesma meta (índices únicos parciais por `goal_id` e item). A tabela `goals` MUST NOT ganhar colunas de vínculo.

#### Scenario: Vínculo com conta e com investimento ao mesmo tempo
- **WHEN** uma linha tenta preencher `account_id` e `investment_id`
- **THEN** o banco recusa a linha

#### Scenario: Vínculo sem item
- **WHEN** uma linha deixa `account_id` e `investment_id` nulos
- **THEN** o banco recusa a linha

#### Scenario: Item repetido na mesma meta
- **WHEN** a mesma conta é vinculada duas vezes à mesma meta
- **THEN** o banco recusa a segunda linha

#### Scenario: Mesmo item em metas diferentes
- **WHEN** o mesmo investimento é vinculado a duas metas
- **THEN** as duas linhas são aceitas

#### Scenario: Excluir a meta
- **WHEN** uma meta é excluída
- **THEN** os vínculos dela são apagados e as contas e os investimentos continuam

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

### Requirement: Marca de investimentos mantidos
A tabela `investments` MUST ter a coluna `held_from` (`date`, nula permitida): o dia do valor mantido quando o banco deixou de enviar aquela posição com saldo. Nula MUST significar que o valor não é mantido. A migration MUST copiar a marca que existir em `connections.investments_held_from` para as posições com saldo daquela conexão e MUST remover essa coluna.

#### Scenario: Posição nova
- **WHEN** uma posição é criada
- **THEN** `held_from` é nula

#### Scenario: Conexão já marcada
- **WHEN** a migration roda e uma conexão está marcada com `2026-12-25`, com 8 posições com saldo e 42 em zero
- **THEN** as 8 ficam com `held_from` `2026-12-25` e as 42 com `held_from` nula

### Requirement: Reparo das posições zeradas de uma vez
A migration MUST reparar as conexões ativas em que nenhuma posição tem saldo e cujo dia mais recente com foto positiva é 30/11/2026 ou depois. Só as posições com foto positiva nesse dia MUST receber de volta aquele saldo; as fotos `0` posteriores delas MUST ser apagadas e `investments_held_from` MUST receber esse dia. Além disso, a migration MUST apagar as fotos `0` a partir de 01/12/2026 que ficam entre duas fotos positivas da mesma posição do Open Finance. Posições manuais e qualquer outra foto MUST NOT mudar.

#### Scenario: Banco ainda zerado
- **WHEN** três posições tinham saldo na foto de 19/12 e foto `0` em 20/12 e 21/12, e nenhuma outra posição do banco tem saldo
- **THEN** as três voltam ao saldo de 19/12, as fotos `0` são apagadas e a conexão fica com `investments_held_from` `2026-12-19`

#### Scenario: Banco que já voltou
- **WHEN** uma posição tem foto positiva em 19/12, foto `0` em 20/12 e foto positiva em 21/12
- **THEN** só a foto de 20/12 é apagada, o saldo atual não muda e a conexão não é marcada

#### Scenario: Banco zerado antes de dezembro
- **WHEN** todas as posições de um banco foram a zero em novembro
- **THEN** os saldos e as fotos não mudam e a conexão não é marcada

#### Scenario: Título que zerou antes dos outros
- **WHEN** a última foto positiva de uma posição é de 05/12 e a das outras do banco é de 19/12
- **THEN** só as de 19/12 são restauradas

#### Scenario: Banco com outras posições com saldo
- **WHEN** só uma das posições do banco está zerada e as outras têm saldo
- **THEN** a posição zerada não é restaurada

#### Scenario: Posição manual encerrada
- **WHEN** uma posição manual foi encerrada em dezembro com valor `0`
- **THEN** ela e as fotos dela não mudam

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

### Requirement: Reparo das posições zeradas junto com uma posição nova
A migration MUST reparar as conexões ativas em que, num dia a partir de 29/12/2026, todas as posições com saldo na foto anterior, sendo duas ou mais, tiveram foto `0`. Cada uma dessas posições que ainda está em zero MUST receber de volta o saldo da última foto positiva, com `held_from` nesse dia e com valor bruto, IR e IOF nulos; valor aplicado, taxa e datas MUST NOT mudar. As fotos `0` dessas posições posteriores à última positiva MUST ser apagadas. Se a posição já voltou a ter saldo, só as fotos `0` entre duas positivas MUST ser apagadas. Posições manuais, posições novas e qualquer outra foto MUST NOT mudar.

#### Scenario: Banco zerado com uma posição nova
- **WHEN** 8 posições tinham saldo na foto de 25/12 e foto `0` em 29/12, e uma posição nova tem saldo desde 29/12
- **THEN** as 8 voltam ao saldo de 25/12 com `held_from` `2026-12-25`, as fotos `0` delas são apagadas e a posição nova não muda

#### Scenario: Mais dias até o deploy
- **WHEN** as 8 posições têm foto `0` em 29/12, 30/12 e 31/12
- **THEN** as três fotos `0` de cada uma são apagadas

#### Scenario: Resgate de uma entre várias
- **WHEN** uma de cinco posições do banco teve foto `0` em 29/12 e as outras quatro continuam com saldo
- **THEN** nada muda nesse banco

#### Scenario: Banco com uma posição só
- **WHEN** a única posição com saldo do banco teve foto `0` em 30/12
- **THEN** nada muda nesse banco

#### Scenario: Banco que voltou antes do deploy
- **WHEN** as posições têm saldo em 25/12, foto `0` em 29/12 e saldo em 30/12
- **THEN** só as fotos de 29/12 são apagadas, o saldo atual não muda e `held_from` fica nula

