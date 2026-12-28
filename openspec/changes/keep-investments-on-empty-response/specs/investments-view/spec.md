## ADDED Requirements

### Requirement: Bancos com valores mantidos
`GET /api/v1/investments` MUST trazer `heldConnections`: os bancos ativos cuja conexão está marcada com valores mantidos e que têm posição com saldo, cada um com `connectionId`, `institutionName` e `valuesDate` (`AAAA-MM-DD`). Sem nenhum, a lista MUST vir vazia. As posições mantidas MUST continuar em `groups` e nos totais.

#### Scenario: Banco marcado
- **WHEN** o Inter tem R$ 5.000,00 em posições e está marcado com `2026-12-19`
- **THEN** `heldConnections` traz o Inter com `valuesDate` `2026-12-19` e `totalCents` inclui `500000`

#### Scenario: Nenhum banco marcado
- **WHEN** todos os bancos mandaram os investimentos
- **THEN** `heldConnections` é vazio

#### Scenario: Banco marcado e arquivado
- **WHEN** o banco marcado é arquivado
- **THEN** ele não aparece em `heldConnections`

### Requirement: Confirmar resgate total
`POST /api/v1/connections/:id/investments-redemption` MUST zerar todas as posições com saldo da conexão, gravar a foto de hoje com `0` para cada uma e limpar a marca, numa única transação, e responder 204. As fotos de dias anteriores MUST NOT mudar. Conexão inexistente ou arquivada MUST responder `NOT_FOUND`. Conexão sem marca MUST responder `CONFLICT`, sem alterar nada.

#### Scenario: Resgate confirmado
- **WHEN** o Inter está marcado, tem 3 posições com saldo e o usuário confirma o resgate
- **THEN** as 3 passam a `0` com a foto de hoje `0`, a marca é limpa e as posições dos outros bancos não mudam

#### Scenario: Banco voltou antes da confirmação
- **WHEN** a sincronização limpou a marca e a confirmação chega depois
- **THEN** a resposta é `CONFLICT` e nenhuma posição muda

#### Scenario: Conexão inexistente
- **WHEN** o id não existe
- **THEN** a resposta é `NOT_FOUND`

### Requirement: Aviso de valores mantidos
A tela Investimentos MUST mostrar no topo, para cada item de `heldConnections`, o aviso "O {banco} não enviou seus investimentos. Mostrando os valores de {dd/mm/aaaa}.", com o botão "Resgatei tudo". O botão MUST abrir uma confirmação que diz que as posições daquele banco vão a zero no Valora, que nada é feito no banco e que o histórico continua; sem confirmar, nada MUST mudar. O aviso MUST NOT usar vermelho nem mostrar valores. MUST caber de 320 px a 1440 px nos dois temas, sem rolagem horizontal, com botão de pelo menos 44 px de toque no celular.

#### Scenario: Aviso
- **WHEN** o Inter está marcado com `2026-12-19`
- **THEN** a tela mostra "O Inter não enviou seus investimentos. Mostrando os valores de 19/12/2026." e as posições dele continuam na lista

#### Scenario: Confirmar
- **WHEN** o usuário aciona "Resgatei tudo" e confirma
- **THEN** as posições do banco saem da lista, o total e o patrimônio são atualizados e o aviso some

#### Scenario: Cancelar
- **WHEN** o usuário aciona "Resgatei tudo" e cancela
- **THEN** nada muda

#### Scenario: Falha ao confirmar
- **WHEN** a API falha na confirmação
- **THEN** a confirmação continua aberta e mostra o erro em linguagem simples

#### Scenario: Banco voltou
- **WHEN** a sincronização seguinte traz os investimentos do banco
- **THEN** o aviso não aparece mais
