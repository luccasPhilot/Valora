## MODIFIED Requirements

### Requirement: Investimentos e foto diária
A sincronização MUST gravar ou atualizar cada investimento pelo `pluggy_investment_id`, com a posição em centavos, o `type` e o `subtype` (nulo quando o Pluggy não manda) e os campos de rentabilidade que vierem: valor aplicado (nulo quando vem zero ou ausente), valor bruto, IR e IOF em centavos, indexador, percentual do indexador, taxa fixa ao ano, rentabilidade de 12 meses, data da compra, vencimento, emissor e se o título paga juros periódicos. Um campo de rentabilidade ausente ou em formato inesperado MUST virar nulo e MUST NOT fazer o banco falhar. A sincronização MUST gravar a foto do dia em `investment_snapshots` de cada investimento que veio na resposta, com a posição, o valor aplicado, o valor bruto e o preço unitário, inclusive os que vêm com saldo zero (como os de `status = TOTAL_WITHDRAWAL`), exceto as posições mantidas descritas abaixo. Todo investimento do banco que **não veio** na resposta e tem posição diferente de zero MUST passar a ter posição `0`, com a foto do dia `0`, **somente** quando a resposta traz ao menos um investimento com saldo e a coleta de investimentos do item foi completa: `status = UPDATED` e `executionStatus = SUCCESS`, ou `executionStatus = PARTIAL_SUCCESS` com `statusDetail.investments.isUpdated = true`. Em qualquer outro caso (coleta parcial, atualização em andamento, `executionStatus` ausente ou desconhecido), a sincronização MUST NOT zerar investimentos ausentes nem gravar foto para eles. Um banco com erro MUST NOT ter investimentos alterados.

Quando o banco tem posições com saldo e a resposta não traz **nenhum investimento com saldo** (só saldos zero, em qualquer estado da coleta, ou lista vazia numa coleta completa), a sincronização MUST manter essas posições como estavam, inclusive o `raw`, MUST NOT gravar foto do dia para elas e MUST marcar a conexão com o dia dos valores mantidos: a foto mais recente dessas posições. Se a conexão já está marcada, a data MUST continuar a mesma. Uma resposta com ao menos um investimento com saldo MUST limpar a marca.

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
- **WHEN** um CDB de `50000` centavos volta na resposta com `status = TOTAL_WITHDRAWAL` e saldo zero, e outro investimento do banco vem com saldo
- **THEN** a posição passa a `0` e a foto do dia guarda `0`, qualquer que seja o estado da coleta

#### Scenario: Investimento que sumiu
- **WHEN** a coleta foi completa e um CDB de `50000` centavos já gravado não vem mais na resposta do banco, que traz outro investimento com saldo
- **THEN** a posição passa a `0` e a foto do dia guarda posição e bruto `0`, sem valor aplicado nem preço unitário

#### Scenario: Lista vazia
- **WHEN** a coleta foi completa e o banco devolve zero investimentos, mas há três gravados com saldo
- **THEN** os três continuam com a posição anterior, nenhuma foto do dia é gravada para eles e a conexão fica marcada com o dia da última foto

#### Scenario: Lista vazia em dias seguidos
- **WHEN** a conexão foi marcada com `2026-12-19` e a lista vem vazia de novo no dia seguinte
- **THEN** as posições continuam iguais e a marca continua `2026-12-19`

#### Scenario: Lista vazia sem posições com saldo
- **WHEN** a coleta foi completa, a lista vem vazia e todas as posições gravadas do banco já estão em `0`
- **THEN** nada muda e a conexão não é marcada

#### Scenario: Banco volta a mandar os investimentos
- **WHEN** uma conexão marcada recebe uma resposta com os mesmos investimentos
- **THEN** as posições e as fotos do dia guardam os valores novos e a marca é limpa

#### Scenario: Banco volta com ids novos
- **WHEN** uma conexão marcada tem três posições e a coleta completa traz três investimentos com outros ids
- **THEN** as três novas são gravadas, as três antigas passam a `0` com a foto do dia `0` e a marca é limpa

#### Scenario: Todas as posições resgatadas de uma vez
- **WHEN** o banco tem 8 posições com saldo e 42 zeradas, e as 50 vêm com `status = TOTAL_WITHDRAWAL` e saldo zero
- **THEN** as 8 continuam com a posição anterior e sem foto do dia, as 42 ganham a foto `0` e a conexão fica marcada com o dia da última foto das 8

#### Scenario: Banco que já estava zerado
- **WHEN** todas as posições do banco já estão em `0` e vêm de novo com `TOTAL_WITHDRAWAL`
- **THEN** elas ganham a foto `0` e a conexão não é marcada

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
