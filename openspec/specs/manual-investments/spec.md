# manual-investments Specification

## Purpose
Posições de investimento de instituições fora do Open Finance (INCO, Binance, corretoras sem conector), com o valor informado à mão em reais: cadastro, atualização, encerramento e exclusão, e a foto diária gravada pela sincronização sem que ela altere, zere ou apague a posição.
## Requirements
### Requirement: Cadastro de posição manual
`POST /api/v1/investments` MUST criar uma posição de investimento manual (`source = 'manual'`) sem conexão e sem id do Pluggy, a partir de `name` (1 a 60 caracteres), `institutionName` (1 a 60 caracteres), `type` e `balanceCents` (inteiro maior que zero). MUST aceitar também três campos opcionais: `appliedCents` (inteiro maior que zero: quanto foi aplicado), `contractedRate` (a taxa combinada, num dos formatos de "Taxa da posição manual") e `dueDate` (`AAAA-MM-DD`: o vencimento, que pode já ter passado). `type` MUST ser um de `FIXED_INCOME`, `MUTUAL_FUND`, `EQUITY`, `ETF`, `CRYPTO` ou `OTHER`; qualquer outro valor, nome ou instituição vazios, `balanceCents` ou `appliedCents` zero, negativo ou com casas decimais, taxa em outro formato e data inválida MUST ser recusados com 400 `VALIDATION_ERROR` e o nome do campo em `details`. A posição MUST guardar `balance_updated_on` com o dia de hoje (fuso de São Paulo) e MUST gravar a foto de hoje em `investment_snapshots`, com o valor aplicado, na mesma transação do banco. A resposta MUST ser 201, MUST trazer `appliedCents`, `contractedRate` e `dueDate` (nulos quando não informados) e MUST NOT expor `raw` nem id do Pluggy.

#### Scenario: Fundo da INCO
- **WHEN** o usuário cria `{ "name": "Fundo INCO", "institutionName": "INCO", "type": "MUTUAL_FUND", "balanceCents": 2500000 }`
- **THEN** a API responde 201 e a posição tem `source` `manual`, `balanceUpdatedOn` de hoje e `appliedCents`, `contractedRate` e `dueDate` nulos

#### Scenario: Com valor aplicado
- **WHEN** o usuário cria a posição com `balanceCents` `2500000` e `appliedCents` `2400000`
- **THEN** a API responde 201 com `appliedCents` `2400000` e a posição rende `100000` (4,2%)

#### Scenario: Com taxa e vencimento
- **WHEN** o usuário cria a posição com `contractedRate` `{ "indexer": "CDI", "indexerPercent": 100, "fixedAnnualPercent": 5 }` e `dueDate` `"2028-03-15"`
- **THEN** a API responde 201 com os mesmos `contractedRate` e `dueDate`

#### Scenario: Foto do dia na criação
- **WHEN** a posição é criada
- **THEN** existe uma foto de hoje com `balanceCents` `2500000` para ela

#### Scenario: Valor zero ou negativo
- **WHEN** o usuário envia `balanceCents` `0` ou `-100`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `balanceCents` em `details` e nada é gravado

#### Scenario: Valor aplicado zero
- **WHEN** o usuário envia `appliedCents` `0`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `appliedCents` em `details` e nada é gravado

#### Scenario: Vencimento inválido
- **WHEN** o usuário envia `dueDate` `"2028-02-31"`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `dueDate` em `details` e nada é gravado

#### Scenario: Tipo desconhecido
- **WHEN** o usuário envia `type` `"STOCKS"`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `type` em `details`

#### Scenario: Instituição vazia
- **WHEN** o usuário envia `institutionName` vazio
- **THEN** a API responde 400 `VALIDATION_ERROR` com `institutionName` em `details`

### Requirement: Atualização do valor e dos dados
`PATCH /api/v1/investments/:id` MUST aceitar, de forma parcial, `name`, `institutionName`, `type`, `balanceCents` (inteiro maior ou igual a zero), `appliedCents`, `contractedRate` e `dueDate` numa posição manual, com as mesmas validações do cadastro. Em `appliedCents`, `contractedRate` e `dueDate`, `null` MUST remover o dado; a taxa MUST ser trocada inteira, nunca em partes. Quando `balanceCents` vier no pedido, o sistema MUST atualizar `balance_updated_on` para hoje e MUST gravar (ou substituir) a foto de hoje com o novo valor e o valor aplicado, na mesma transação do banco. Mudar só nome, instituição, tipo, valor aplicado, taxa ou vencimento MUST NOT alterar `balance_updated_on` nem as fotos. Um `balanceCents` zero MUST encerrar a posição (ela passa a contar como "zerada", e a foto de hoje fica sem valor aplicado) e um valor maior que zero MUST reabri-la. Como a posição encerrada sai da lista, a tela MUST pedir confirmação antes de encerrar. Um id inexistente MUST responder 404 `NOT_FOUND` e uma posição do Open Finance MUST responder 409 `OPEN_FINANCE_READ_ONLY`.

#### Scenario: Atualizar o valor
- **WHEN** o usuário envia `{ "balanceCents": 2600000 }` para uma posição de R$ 25.000,00
- **THEN** o saldo passa a `2600000`, `balanceUpdatedOn` é hoje e a foto de hoje vale `2600000`

#### Scenario: Informar o valor aplicado depois
- **WHEN** o usuário envia só `{ "appliedCents": 2400000 }` para uma posição de R$ 25.000,00 atualizada há 10 dias
- **THEN** a posição passa a render `100000` e `balanceUpdatedOn` continua o de 10 dias atrás

#### Scenario: Remover o valor aplicado
- **WHEN** o usuário envia `{ "appliedCents": null }`
- **THEN** a posição fica sem rendimento e sai da conta de "Já rendeu"

#### Scenario: Informar a taxa depois
- **WHEN** o usuário envia só `{ "contractedRate": { "indexer": null, "indexerPercent": null, "fixedAnnualPercent": 15 } }` para uma posição sem taxa atualizada há 10 dias
- **THEN** a posição passa a render 15% ao ano e `balanceUpdatedOn` continua o de 10 dias atrás

#### Scenario: Remover a taxa
- **WHEN** o usuário envia `{ "contractedRate": null }`
- **THEN** a posição fica sem taxa e sai da conta de "Rende por ano"

#### Scenario: Prazo prorrogado
- **WHEN** uma posição de 15% ao ano venceu ontem e o usuário envia só `{ "dueDate": "2028-09-15" }`
- **THEN** ela volta a render 15% ao ano e o saldo não muda

#### Scenario: Atualizar duas vezes no mesmo dia
- **WHEN** o valor é atualizado duas vezes hoje
- **THEN** existe uma única foto de hoje, com o último valor

#### Scenario: Renomear não mexe no valor
- **WHEN** o usuário envia só `{ "name": "INCO Renda" }`
- **THEN** o nome muda e `balanceUpdatedOn` e as fotos continuam como estavam

#### Scenario: Encerrar a posição
- **WHEN** o usuário envia `{ "balanceCents": 0 }`
- **THEN** a posição fica com saldo `0`, a foto de hoje vale `0`, sem valor aplicado, e a posição passa a contar em `closedCount`

#### Scenario: Confirmação ao encerrar na tela
- **WHEN** o usuário toca em "Encerrar posição" no painel
- **THEN** a tela pede confirmação, dizendo que a posição sai da lista e o histórico continua, e só então envia `{ "balanceCents": 0 }`

#### Scenario: Posição do Open Finance
- **WHEN** o usuário envia qualquer campo para um investimento que veio do Pluggy
- **THEN** a API responde 409 `OPEN_FINANCE_READ_ONLY` e nada muda

#### Scenario: Id inexistente
- **WHEN** o id não existe
- **THEN** a API responde 404 `NOT_FOUND` com mensagem que cita o id

### Requirement: Exclusão de posição manual
`DELETE /api/v1/investments/:id` MUST excluir uma posição manual, apagando as fotos dela e os vínculos que metas tenham com ela (as metas e os aportes delas continuam), e MUST responder 204. Uma posição do Open Finance MUST responder 409 `OPEN_FINANCE_READ_ONLY` e um id inexistente MUST responder 404 `NOT_FOUND`. A tela MUST pedir confirmação e MUST avisar que o histórico dessa posição some da evolução do patrimônio.

#### Scenario: Excluir
- **WHEN** o usuário exclui uma posição manual vinculada a uma meta
- **THEN** a API responde 204, a posição e as fotos somem, o vínculo é removido e a meta continua existindo

#### Scenario: Excluir do Open Finance
- **WHEN** o id é de um investimento do Pluggy
- **THEN** a API responde 409 `OPEN_FINANCE_READ_ONLY` e o investimento continua

#### Scenario: Confirmação na tela
- **WHEN** o usuário aciona "Excluir" numa posição manual
- **THEN** a tela pede confirmação e diz que o histórico dela sai do patrimônio

### Requirement: Foto diária das posições manuais
Toda sincronização (agendada ou manual) MUST gravar, depois de sincronizar os bancos e **mesmo que algum banco tenha falhado**, a foto do dia de cada posição manual com o saldo e o valor aplicado atuais dela, substituindo a foto de hoje se já existir. Posição manual encerrada (saldo zero) MUST também receber a foto `0`, sem valor aplicado. Se esse passo falhar, a sincronização MUST seguir para os alertas, MUST registrar nos logs só o tipo do erro e MUST NOT mudar o resultado dos bancos.

#### Scenario: Valor repetido
- **WHEN** a sincronização roda 10 dias depois da última atualização de uma posição de R$ 25.000,00
- **THEN** existe uma foto de hoje de `2500000` para ela

#### Scenario: Valor aplicado na foto
- **WHEN** a sincronização roda e a posição tem `appliedCents` `2400000`
- **THEN** a foto de hoje guarda `2400000` como valor aplicado

#### Scenario: Banco com falha
- **WHEN** a sincronização termina com um banco em falha
- **THEN** as fotos das posições manuais do dia são gravadas assim mesmo

#### Scenario: Sem posições manuais
- **WHEN** não há nenhuma posição manual
- **THEN** o passo não grava nada e a sincronização termina normalmente

#### Scenario: Falha ao gravar as fotos
- **WHEN** a gravação das fotos manuais falha
- **THEN** os alertas ainda são avaliados, o resultado dos bancos não muda e o log traz só o tipo do erro

### Requirement: A sincronização não toca nas posições manuais
A sincronização MUST NOT alterar, zerar ou apagar uma posição manual. O passo "posição que sumiu = posição zerada" MUST valer só para investimentos de uma conexão (`source = 'open_finance'`).

#### Scenario: Sincronizar com a lista do banco vazia
- **WHEN** um banco devolve nenhum investimento e existe uma posição manual de R$ 25.000,00
- **THEN** a posição manual continua com saldo `2500000`

#### Scenario: Banco arquivado
- **WHEN** qualquer banco é arquivado
- **THEN** as posições manuais continuam na lista e no patrimônio

### Requirement: Origem e atualização nas respostas
Cada item de `GET /api/v1/investments` MUST trazer `source` (`open_finance` ou `manual`) e `balanceUpdatedOn` (`AAAA-MM-DD` em posição manual, nulo em posição do Open Finance). Em posição manual, `institutionName` MUST ser a instituição informada pelo usuário e `subtype` MUST ser nulo.

#### Scenario: Item manual
- **WHEN** a lista traz o Fundo INCO criado em 10/11
- **THEN** o item tem `source` `manual`, `balanceUpdatedOn` `2026-11-10`, `institutionName` `INCO` e `subtype` nulo

#### Scenario: Item do Open Finance
- **WHEN** a lista traz um CDB do Pluggy
- **THEN** o item tem `source` `open_finance` e `balanceUpdatedOn` nulo

### Requirement: Taxa da posição manual
A taxa de uma posição manual MUST ser opcional, MUST valer para qualquer `type` e MUST ter um destes quatro formatos, com percentual maior que zero e até duas casas decimais:

- percentual do CDI ("110% do CDI"): `indexer` `CDI`, `indexerPercent` até `500` e `fixedAnnualPercent` nulo;
- CDI mais taxa fixa ("CDI + 5%"): `indexer` `CDI`, `indexerPercent` `100` e `fixedAnnualPercent` até `100`;
- IPCA mais taxa fixa ("IPCA + 8%"): `indexer` `IPCA`, `indexerPercent` `100` e `fixedAnnualPercent` até `100`;
- prefixada ("15% ao ano"): `indexer` e `indexerPercent` nulos e `fixedAnnualPercent` até `100`.

Qualquer outra combinação MUST ser recusada com 400 `VALIDATION_ERROR` e `contractedRate` em `details`. O sistema MUST NOT calcular nem alterar o valor atual da posição a partir da taxa.

#### Scenario: Percentual do CDI
- **WHEN** o usuário envia `contractedRate` `{ "indexer": "CDI", "indexerPercent": 110, "fixedAnnualPercent": null }` numa posição do tipo `MUTUAL_FUND`
- **THEN** a API aceita e devolve a mesma taxa

#### Scenario: Taxa zero
- **WHEN** o usuário envia `contractedRate` `{ "indexer": "CDI", "indexerPercent": 0, "fixedAnnualPercent": null }`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `contractedRate` em `details` e nada é gravado

#### Scenario: Taxa sem a vírgula
- **WHEN** o usuário envia uma taxa prefixada de `1500` no lugar de `15`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `contractedRate` em `details` e nada é gravado

#### Scenario: Combinação não aceita
- **WHEN** o usuário envia 110% do CDI mais 2% ao ano, ou uma taxa em `IGPM`
- **THEN** a API responde 400 `VALIDATION_ERROR` com `contractedRate` em `details` e nada é gravado

#### Scenario: A taxa não muda o valor atual
- **WHEN** uma posição de R$ 25.000,00 a 15% ao ano passa 30 dias sem atualização
- **THEN** o saldo e a foto de hoje continuam em `2500000`

### Requirement: Rendimento no painel da posição manual
O painel de adicionar e de editar uma posição manual MUST ter três campos opcionais, juntos e depois dos obrigatórios: "Valor aplicado", "Taxa" e "Vencimento". Em "Taxa", o usuário MUST escolher entre "Sem taxa", "% do CDI", "CDI +", "IPCA +" e "Prefixada" e digitar só o percentual, com vírgula ou ponto; percentual vazio, inválido ou fora dos limites MUST mostrar o erro no campo e MUST NOT salvar. O painel MUST explicar, em texto curto, que:

- o valor aplicado é a soma do que foi colocado e fica em branco quando o investimento paga juros ou parcelas no caminho, porque o que já foi pago não entra na conta;
- a taxa é a bruta do contrato, ao ano, e, com "IPCA +", a conta usa o IPCA dos últimos 12 meses.

O painel de edição MUST mostrar a fatia da posição na carteira e, com valor aplicado, o rendimento em reais e em percentual, em vermelho quando for negativo. Com "Ocultar valores" ligado, o campo do valor aplicado e o rendimento em reais MUST NOT revelar os valores, e deixar o campo em branco MUST manter o valor salvo; a taxa, o vencimento e os percentuais continuam visíveis.

#### Scenario: Deixar em branco
- **WHEN** o usuário cadastra uma posição sem preencher os três campos
- **THEN** a posição é salva, e a linha dela não mostra taxa, vencimento nem rendimento

#### Scenario: Informar o valor aplicado
- **WHEN** o usuário abre uma posição de R$ 25.000,00, informa "R$ 24.000,00" em "Valor aplicado" e salva
- **THEN** a linha passa a mostrar "+ 4,2%"

#### Scenario: Informar a taxa
- **WHEN** o CDI diário guardado é `0.050788` e o usuário escolhe "CDI +", digita "5" e salva
- **THEN** a linha passa a mostrar "CDI + 5%" e "19,33% a.a."

#### Scenario: Taxa com vírgula
- **WHEN** o usuário escolhe "Prefixada", digita "12,5" e salva
- **THEN** a linha passa a mostrar "12,5% a.a."

#### Scenario: Taxa sem o número
- **WHEN** o usuário escolhe "% do CDI" e salva sem digitar o percentual
- **THEN** o campo mostra que falta o percentual e nada é enviado

#### Scenario: Tirar a taxa
- **WHEN** o usuário abre uma posição de "110% do CDI", escolhe "Sem taxa" e salva
- **THEN** a linha deixa de mostrar a taxa

#### Scenario: Limpar o valor aplicado
- **WHEN** os valores estão visíveis e o usuário apaga o valor aplicado e salva
- **THEN** a linha deixa de mostrar rendimento

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado e o usuário abre a edição
- **THEN** o campo não revela o valor aplicado, e salvar sem mexer nele não o altera

#### Scenario: Fatia da carteira
- **WHEN** o usuário abre a edição de uma posição que é 4,2% da carteira
- **THEN** o painel mostra "4,2% da carteira"

