## MODIFIED Requirements

### Requirement: Bancos com valores mantidos
`GET /api/v1/investments` MUST trazer `heldConnections`: os bancos ativos com ao menos uma posição mantida, cada um com `connectionId`, `institutionName`, `positionsCount` (quantas posições estão mantidas) e `valuesDate` (`AAAA-MM-DD`, a data mais antiga entre elas). Sem nenhum, a lista MUST vir vazia. As posições mantidas MUST continuar em `groups` e nos totais.

#### Scenario: Banco marcado
- **WHEN** o Inter tem R$ 5.000,00 em 3 posições, todas mantidas desde `2026-12-19`
- **THEN** `heldConnections` traz o Inter com `positionsCount` `3` e `valuesDate` `2026-12-19`, e `totalCents` inclui `500000`

#### Scenario: Banco com posições mantidas e uma nova
- **WHEN** o Inter tem 8 posições mantidas e um CDB novo com saldo
- **THEN** `positionsCount` é `8` e `totalCents` inclui as 9

#### Scenario: Datas diferentes
- **WHEN** duas posições do banco estão mantidas, uma desde `2026-12-25` e outra desde `2026-12-29`
- **THEN** `valuesDate` é `2026-12-25`

#### Scenario: Nenhum banco marcado
- **WHEN** todos os bancos mandaram os investimentos
- **THEN** `heldConnections` é vazio

#### Scenario: Banco marcado e arquivado
- **WHEN** o banco com posições mantidas é arquivado
- **THEN** ele não aparece em `heldConnections`

### Requirement: Confirmar resgate total
`POST /api/v1/connections/:id/investments-redemption` MUST zerar as posições **mantidas** da conexão, gravar a foto de hoje com `0` para cada uma e limpar a marca delas, numa única transação, e responder 204. As outras posições do banco e as fotos de dias anteriores MUST NOT mudar. Conexão inexistente ou arquivada MUST responder `NOT_FOUND`. Conexão sem posição mantida MUST responder `CONFLICT`, sem alterar nada.

#### Scenario: Resgate confirmado
- **WHEN** o Inter tem 3 posições mantidas e o usuário confirma o resgate
- **THEN** as 3 passam a `0` com a foto de hoje `0`, a marca delas é limpa e as posições dos outros bancos não mudam

#### Scenario: Posição nova no mesmo banco
- **WHEN** o Inter tem 8 posições mantidas e um CDB novo com saldo, e o usuário confirma o resgate
- **THEN** as 8 passam a `0` e o CDB novo continua com o saldo e a foto dele

#### Scenario: Banco voltou antes da confirmação
- **WHEN** a sincronização liberou todas as posições e a confirmação chega depois
- **THEN** a resposta é `CONFLICT` e nenhuma posição muda

#### Scenario: Conexão inexistente
- **WHEN** o id não existe
- **THEN** a resposta é `NOT_FOUND`

### Requirement: Aviso de valores mantidos
A tela Investimentos MUST mostrar no topo, para cada item de `heldConnections`, o aviso "{n} investimentos do {banco} não vieram. Mostrando os valores de {dd/mm/aaaa}." ou, com um só, "1 investimento do {banco} não veio. Mostrando o valor de {dd/mm/aaaa}.", com o botão "Resgatei tudo". O botão MUST abrir uma confirmação que diz quantos investimentos vão a zero no Valora, que os outros daquele banco continuam, que nada é feito no banco e que o histórico continua; sem confirmar, nada MUST mudar. O aviso MUST NOT usar vermelho nem mostrar valores em dinheiro. MUST caber de 320 px a 1440 px nos dois temas, sem rolagem horizontal, com botão de pelo menos 44 px de toque no celular.

#### Scenario: Aviso
- **WHEN** o Inter tem 8 posições mantidas desde `2026-12-25`
- **THEN** a tela mostra "8 investimentos do Inter não vieram. Mostrando os valores de 25/12/2026." e as posições continuam na lista

#### Scenario: Aviso com um só
- **WHEN** o Inter tem 1 posição mantida desde `2026-12-25`
- **THEN** a tela mostra "1 investimento do Inter não veio. Mostrando o valor de 25/12/2026."

#### Scenario: Confirmar
- **WHEN** o usuário aciona "Resgatei tudo" e confirma
- **THEN** as posições mantidas saem da lista, as outras do banco continuam, o total e o patrimônio são atualizados e o aviso some

#### Scenario: Cancelar
- **WHEN** o usuário aciona "Resgatei tudo" e cancela
- **THEN** nada muda

#### Scenario: Falha ao confirmar
- **WHEN** a API falha na confirmação
- **THEN** a confirmação continua aberta e mostra o erro em linguagem simples

#### Scenario: Banco voltou
- **WHEN** a sincronização seguinte traz com saldo todas as posições mantidas
- **THEN** o aviso não aparece mais
