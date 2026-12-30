## MODIFIED Requirements

### Requirement: Investimentos e foto diária
A sincronização MUST gravar ou atualizar cada investimento pelo `pluggy_investment_id`, com a posição em centavos, o `type` e o `subtype` (nulo quando o Pluggy não manda) e os campos de rentabilidade que vierem: valor aplicado (nulo quando vem zero ou ausente), valor bruto, IR e IOF em centavos, indexador, percentual do indexador, taxa fixa ao ano, rentabilidade de 12 meses, data da compra, vencimento, emissor e se o título paga juros periódicos. Um campo de rentabilidade ausente ou em formato inesperado MUST virar nulo e MUST NOT fazer o banco falhar. A sincronização MUST gravar a foto do dia em `investment_snapshots` de cada investimento que veio na resposta, com a posição, o valor aplicado, o valor bruto e o preço unitário, inclusive os que vêm com saldo zero (como os de `status = TOTAL_WITHDRAWAL`), exceto as posições mantidas descritas abaixo. Um banco com erro MUST NOT ter investimentos alterados.

Uma posição que tinha saldo **sumiu** quando vem com saldo zero, em qualquer estado da coleta, ou quando não vem e a coleta de investimentos do item foi completa: `status = UPDATED` e `executionStatus = SUCCESS`, ou `executionStatus = PARTIAL_SUCCESS` com `statusDetail.investments.isUpdated = true`. Em qualquer outro caso (coleta parcial, atualização em andamento, `executionStatus` ausente ou desconhecido), a posição que não veio MUST NOT ser alterada, marcada nem ganhar foto.

A decisão MUST ser tomada por posição, e uma posição nova na resposta MUST NOT influenciar as que já existiam:

- Entre as posições com saldo e ainda não mantidas, se **ao menos uma** volta com saldo, as que sumiram MUST passar a `0`, com a foto do dia `0`.
- Se **nenhuma** delas volta com saldo, as que sumiram MUST ser mantidas: ficam como estavam, inclusive o `raw`, sem foto do dia, e `held_from` recebe o dia da última foto de cada uma.
- Uma posição já mantida que some de novo MUST continuar como está, sem foto do dia e com a mesma data.
- Uma posição que vem com saldo MUST ser gravada com a foto do dia e MUST ter a marca limpa.

Uma posição nova (id ainda não gravado) com saldo e com o mesmo tipo, subtipo, nome, data da compra e vencimento de uma mantida (datas ausentes nas duas contam como iguais) MUST ser tratada como a mesma posição com outro id: a mantida passa a `0`, com a foto do dia `0` e a marca limpa. Isso MUST acontecer só quando a quantidade de posições com essa combinação é igual dos dois lados; senão, as mantidas MUST continuar mantidas.

#### Scenario: Investimento existente
- **WHEN** um investimento já gravado volta com outra posição
- **THEN** a linha é atualizada e a foto do dia guarda a posição nova

#### Scenario: Subtipo gravado
- **WHEN** o Pluggy manda `type` `FIXED_INCOME` e `subtype` `CDB`
- **THEN** a linha guarda os dois

#### Scenario: Campos de rentabilidade
- **WHEN** um CDB vem com `amountOriginal` `9000`, `amount` `10100`, `taxes` `200`, `taxes2` `0`, `balance` `9900`, `rate` `108`, `rateType` `CDI`, `value` `1.12` e `dueDate` `2029-03-15T03:00:00.000Z`
- **THEN** a linha guarda aplicado `900000`, bruto `1010000`, IR `20000`, IOF `0`, 108% do `CDI` e vencimento `2029-03-15`, e a foto do dia guarda posição `990000`, aplicado `900000`, bruto `1010000` e preço unitário `1.12`

#### Scenario: Valor aplicado zero
- **WHEN** um CDB com saldo vem com `amountOriginal` `0`
- **THEN** o valor aplicado fica nulo na linha e na foto

#### Scenario: Campo em formato inesperado
- **WHEN** um CDB vem com `rate` `"108%"` e saldo válido
- **THEN** o percentual do indexador fica nulo, a posição e a foto são gravadas e o banco termina com sucesso

#### Scenario: Resgate total informado pelo Pluggy
- **WHEN** um CDB de `50000` centavos volta na resposta com `status = TOTAL_WITHDRAWAL` e saldo zero, e outro investimento que o banco já tinha vem com saldo
- **THEN** a posição passa a `0` e a foto do dia guarda `0`, qualquer que seja o estado da coleta

#### Scenario: Investimento que sumiu
- **WHEN** a coleta foi completa e um CDB de `50000` centavos já gravado não vem mais na resposta do banco, que traz com saldo outro investimento que ele já tinha
- **THEN** a posição passa a `0` e a foto do dia guarda `0`

#### Scenario: Lista vazia
- **WHEN** a coleta foi completa e o banco devolve zero investimentos, mas há três gravados com saldo
- **THEN** os três continuam com a posição anterior, nenhuma foto do dia é gravada para eles e cada um fica com `held_from` no dia da última foto

#### Scenario: Lista vazia em dias seguidos
- **WHEN** as posições estão mantidas desde `2026-12-19` e a lista vem vazia de novo no dia seguinte
- **THEN** elas continuam iguais e `held_from` continua `2026-12-19`

#### Scenario: Lista vazia sem posições com saldo
- **WHEN** a coleta foi completa, a lista vem vazia e todas as posições gravadas do banco já estão em `0`
- **THEN** nada muda e nenhuma posição é marcada

#### Scenario: Banco volta a mandar os investimentos
- **WHEN** um banco com posições mantidas manda todas elas com saldo
- **THEN** as posições e as fotos do dia guardam os valores novos e a marca delas é limpa

#### Scenario: Só parte das mantidas volta
- **WHEN** 8 posições estão mantidas e 5 voltam com saldo
- **THEN** as 5 são gravadas com a foto do dia e sem marca, e as outras 3 continuam mantidas

#### Scenario: Banco volta com ids novos
- **WHEN** um banco com três posições mantidas traz três investimentos com outros ids e o mesmo tipo, subtipo, nome, data da compra e vencimento
- **THEN** as três novas são gravadas e as três antigas passam a `0`, com a foto do dia `0` e sem marca

#### Scenario: Título novo com o mesmo nome
- **WHEN** um CDB mantido foi comprado em 07/12 e chega um CDB novo com o mesmo nome, comprado em 22/12
- **THEN** o novo é gravado e o antigo continua mantido

#### Scenario: Quantidades diferentes
- **WHEN** dois CDBs mantidos têm a mesma combinação e chega só um novo com ela
- **THEN** o novo é gravado e os dois antigos continuam mantidos

#### Scenario: Todas as posições resgatadas de uma vez
- **WHEN** o banco tem 8 posições com saldo e 42 zeradas, e as 50 vêm com `status = TOTAL_WITHDRAWAL` e saldo zero
- **THEN** as 8 continuam com a posição anterior, sem foto do dia e com `held_from` no dia da última foto, e as 42 ganham a foto `0`

#### Scenario: Todas zeradas e uma posição nova
- **WHEN** o banco tem 8 posições com saldo, as 8 vêm com saldo zero e um CDB novo vem com saldo
- **THEN** o CDB novo é gravado com a foto do dia e as 8 ficam mantidas, sem foto do dia

#### Scenario: Posição nova no dia seguinte
- **WHEN** 8 posições estão mantidas e o CDB novo da véspera vem de novo com saldo
- **THEN** o CDB novo é atualizado e as 8 continuam mantidas, com a mesma data

#### Scenario: Banco que já estava zerado
- **WHEN** todas as posições do banco já estão em `0` e vêm de novo com `TOTAL_WITHDRAWAL`
- **THEN** elas ganham a foto `0` e nenhuma é marcada

#### Scenario: Coleta parcial
- **WHEN** o item vem com `executionStatus = PARTIAL_SUCCESS` e `statusDetail.investments.isUpdated = false`, e um CDB de `50000` centavos já gravado não vem na resposta
- **THEN** a posição continua `50000` e nenhuma foto do dia é gravada para ele

#### Scenario: Banco atualizando
- **WHEN** o item está com `status = UPDATING` e a lista de investimentos vem vazia, mas há três gravados com saldo
- **THEN** os três continuam com a posição anterior e sem foto `0`

#### Scenario: Banco com erro
- **WHEN** a sincronização do banco falha
- **THEN** nenhum investimento dele é alterado

#### Scenario: Volta depois de sumir
- **WHEN** um investimento zerado por ter sumido volta na resposta seguinte com `50000` centavos
- **THEN** a posição e a foto do dia voltam a `50000`
