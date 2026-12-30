# investments-view Specification

## Purpose
Consulta das posições de investimento (total, grupos por tipo e posições), rótulos em português por tipo e subtipo, e a tela de Investimentos.
## Requirements
### Requirement: Posições de investimento
`GET /api/v1/investments` MUST devolver as posições dos investimentos de conexões **ativas** (não arquivadas) e **todas as posições manuais** (que não têm conexão), agrupadas por `type`, com `totals`, `marketRates` e `groups`. `totals` MUST trazer `totalCents`, `positionsCount`, `closedCount`, `annualRate` (`percent`, `cdiPercent`, `coveragePercent`, ou nulo) e `gain` (`cents`, `percent`, `coveragePercent`, ou nulo). `marketRates` MUST trazer `cdi` (`annualPercent`, `date`, ou nulo) e `ipca` (`twelveMonthsPercent`, `month`, ou nulo). Cada grupo MUST trazer `type`, `totalCents`, `percent` e `items`. Cada item MUST trazer `id`, `name`, `subtype`, `balanceCents`, `percent`, `institutionName`, `source`, `balanceUpdatedOn`, `contractedRate` (`indexer`, `indexerPercent`, `fixedAnnualPercent`, ou nulo), `annualRatePercent`, `lastTwelveMonths` (`percent`, `cdiPercent`, ou nulo), `appliedCents`, `gain` (`cents`, `percent`, ou nulo), `grossCents`, `incomeTaxCents`, `iofCents`, `purchaseDate`, `dueDate`, `issuerName` e `paysCoupon`, com nulo no que não existe. Posições com saldo zero MUST ficar fora de `items` e dos cálculos e MUST ser contadas em `closedCount`. A resposta MUST NOT expor `raw`, o preço unitário nem o id do Pluggy.

#### Scenario: Total e grupos
- **WHEN** há um CDB de R$ 1.000,00, um Tesouro de R$ 500,00 (ambos `FIXED_INCOME`) e um fundo de R$ 500,00 (`MUTUAL_FUND`)
- **THEN** `totalCents` é `200000`, o grupo `FIXED_INCOME` tem `totalCents` `150000` e `percent` `75`, e o grupo `MUTUAL_FUND` tem `percent` `25`

#### Scenario: Manual e Open Finance no mesmo grupo
- **WHEN** há um CDB do Pluggy de R$ 1.000,00 e uma posição manual `FIXED_INCOME` de R$ 500,00
- **THEN** o grupo `FIXED_INCOME` tem `totalCents` `150000` e dois itens, um com `source` `open_finance` e outro com `source` `manual`

#### Scenario: Taxa e rendimento no item
- **WHEN** um CDB de 108% do CDI tem `900000` centavos aplicados e saldo `990000`, e o CDI diário guardado é `0.050788`
- **THEN** o item traz `annualRatePercent` `14.82` e `gain` com `cents` `90000` e `percent` `10`

#### Scenario: Posição manual com taxa e vencimento
- **WHEN** uma posição manual tem taxa de 15% ao ano, vencimento em `2028-03-15` e nenhum valor aplicado
- **THEN** o item traz `contractedRate` com `fixedAnnualPercent` `15`, `annualRatePercent` `15`, `dueDate` `2028-03-15` e nulo em `appliedCents`, `gain`, `grossCents`, `incomeTaxCents`, `iofCents`, `purchaseDate`, `issuerName` e `paysCoupon`

#### Scenario: Fundo do Open Finance
- **WHEN** um fundo vem sem valor aplicado, sem taxa e com 12% de rentabilidade em 12 meses
- **THEN** o item traz `contractedRate`, `annualRatePercent`, `appliedCents` e `gain` nulos e `lastTwelveMonths` com `percent` `12`

#### Scenario: Índices ainda não guardados
- **WHEN** nenhum índice foi guardado
- **THEN** a API responde 200, `marketRates` traz `cdi` e `ipca` nulos e o rendimento das posições continua na resposta

#### Scenario: Posição zerada
- **WHEN** um CDB resgatado tem saldo `0`
- **THEN** ele não aparece em `items`, `closedCount` conta 1 e `positionsCount` não o conta

#### Scenario: Banco arquivado
- **WHEN** a conexão de um investimento está arquivada
- **THEN** a posição não aparece e não entra no total, na taxa nem no rendimento

#### Scenario: Banco arquivado e posição manual
- **WHEN** um banco com R$ 2.000,00 em investimentos está arquivado e há uma posição manual de R$ 3.000,00
- **THEN** o total é `300000`

#### Scenario: Ordem
- **WHEN** há grupos e posições de tamanhos diferentes
- **THEN** os grupos vêm do maior para o menor total e, em cada grupo, as posições do maior para o menor saldo

#### Scenario: Sem investimentos
- **WHEN** não há nenhuma posição com saldo
- **THEN** `totalCents` é `0`, `groups` é vazio, `annualRate` e `gain` são nulos e `percent` nunca divide por zero

### Requirement: Rótulos por tipo e subtipo
A tela MUST traduzir os tipos para "Renda fixa" (`FIXED_INCOME`), "Fundos" (`MUTUAL_FUND`), "Ações" (`EQUITY`), "ETFs" (`ETF`), "Títulos e previdência" (`SECURITY`), "COE" (`COE`) e "Criptomoedas" (`CRYPTO`), e qualquer outro valor, inclusive `OTHER`, para "Outros". Subtipos conhecidos (CDB, LCI, LCA, Tesouro Direto, fundos) MUST ter nome em português e os desconhecidos MUST aparecer sem quebrar a tela. Uma posição sem subtipo MUST mostrar só a instituição na linha.

#### Scenario: Tipo conhecido
- **WHEN** o grupo é `FIXED_INCOME`
- **THEN** a tela mostra "Renda fixa"

#### Scenario: Criptomoedas
- **WHEN** o grupo é `CRYPTO`
- **THEN** a tela mostra "Criptomoedas"

#### Scenario: Tipo desconhecido
- **WHEN** o grupo vem com um tipo que o app não conhece
- **THEN** a tela mostra "Outros"

#### Scenario: Subtipo sem tradução
- **WHEN** o subtipo é um código que o app não conhece
- **THEN** a linha mostra o código de forma legível, sem erro

#### Scenario: Posição sem subtipo
- **WHEN** uma posição manual tem `subtype` nulo e instituição "Binance"
- **THEN** a linha mostra "Binance", sem separador solto

### Requirement: Tela de Investimentos
A área "Investimentos" (`/investimentos`) MUST aparecer no menu lateral, depois de Contas, e mostrar o total, o gráfico da composição e as posições de cada tipo com "subtipo · instituição" e o saldo. Junto do total, MUST mostrar a taxa ao ano da carteira ("14,14% a.a.", com o equivalente em "% do CDI" e a palavra "Bruto") e quanto a carteira já rendeu desde a aplicação (em reais e em percentual sobre o aplicado), cada um com a parte da carteira que cobre quando ela é menor que 100%; o número que não puder ser calculado MUST NOT aparecer. Os nomes dos dois números ("Rende por ano" e "Já rendeu") MUST existir para leitor de tela e MUST NOT ocupar espaço na tela. MUST mostrar o CDI ao ano e o IPCA de 12 meses com a data a que se referem. Cada posição MUST mostrar, quando houver, a taxa contratada, a taxa ao ano, o vencimento (mês e ano) e quanto já rendeu em percentual. Ganho MUST usar `+` e a cor `positive`; perda, inclusive a rentabilidade negativa de um fundo em 12 meses, MUST usar `−` e a cor `destructive` (vermelho). MUST mostrar, só quando houver, a linha com a quantidade de posições zeradas. MUST ter o botão "Adicionar investimento", que abre um painel de formulário (folha inferior no celular, lateral no tablet e janela no computador) com nome, instituição, tipo, valor atual e, opcionais, valor aplicado, taxa e vencimento. Cada posição manual MUST trazer o selo "Manual" e "Atualizado em dd/mm/aaaa"; passados mais de 30 dias sem atualizar, a linha MUST dizer "Desatualizado" em texto, sem usar vermelho. Tocar numa posição manual MUST abrir o painel de edição, com "Atualizar valor", "Salvar" e "Excluir"; tocar numa posição do Open Finance MUST abrir o detalhe, só de leitura. A tela MUST ter os estados carregando, vazio e erro, funcionar de 320 px a 1440 px nos dois temas sem rolagem horizontal e respeitar "Ocultar valores".

#### Scenario: Menu
- **WHEN** o app abre
- **THEN** o menu lateral tem o item "Investimentos" depois de "Contas"

#### Scenario: Rende por ano e Já rendeu
- **WHEN** a carteira rende 14,14% ao ano (103,3% do CDI) e já rendeu R$ 1.000,00 (7,1%), com 75% de cobertura nos dois
- **THEN** a tela mostra "14,14% a.a.", "103,3% do CDI", "Bruto", "+ R$ 1.000,00" e "+ 7,1% desde a aplicação", e diz que cada número considera 75% da carteira

#### Scenario: Cobertura total
- **WHEN** todas as posições têm taxa ao ano
- **THEN** a taxa ao ano da carteira não mostra a frase de cobertura

#### Scenario: Só fundos
- **WHEN** a carteira só tem fundos sem valor aplicado
- **THEN** a taxa ao ano e o rendimento da carteira não aparecem e o resto da tela funciona

#### Scenario: CDBs com o mesmo nome
- **WHEN** dois CDBs do mesmo banco têm o mesmo nome, um de 100% do CDI que vence em abril de 2027 e outro de 110% do CDI que vence em setembro de 2029
- **THEN** cada linha mostra a própria taxa e o próprio vencimento

#### Scenario: Linha da posição manual com taxa
- **WHEN** uma posição manual da INCO tem a taxa "CDI + 5%", 19,33% ao ano, e vence em março de 2028
- **THEN** a linha mostra "Manual", "CDI + 5%", "19,33% a.a.", "Vence em mar. 2028" e "Atualizado em" com a data

#### Scenario: Posição com perda
- **WHEN** uma posição caiu 4% desde a aplicação
- **THEN** a linha mostra "− 4%" em vermelho

#### Scenario: Carteira com perda
- **WHEN** a carteira vale R$ 400,00 a menos que o aplicado (4%)
- **THEN** "− R$ 400,00" e "− 4%" aparecem em vermelho

#### Scenario: Fundo que perdeu em 12 meses
- **WHEN** um fundo teve rentabilidade de −8,3% em 12 meses
- **THEN** a linha mostra "−8,3% em 12 meses" em vermelho

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** o total, os saldos e o rendimento em reais aparecem mascarados, os percentuais continuam visíveis e os campos de valor do painel não revelam o saldo nem o valor aplicado

#### Scenario: Sem investimentos
- **WHEN** não há posições
- **THEN** a tela mostra o estado vazio com as ações "Adicionar investimento" e "Ver contas"

#### Scenario: Adicionar um investimento
- **WHEN** o usuário preenche "Fundo INCO", "INCO", "Fundos", "R$ 25.000,00" e salva
- **THEN** a tela mostra a posição no grupo "Fundos" com o selo "Manual" e o total sobe R$ 25.000,00

#### Scenario: Selo e data
- **WHEN** uma posição manual foi atualizada em 10/11/2026
- **THEN** a linha mostra "Manual" e "Atualizado em 10/11/2026"

#### Scenario: Posição desatualizada
- **WHEN** a última atualização de uma posição manual foi há 45 dias
- **THEN** a linha mostra "Desatualizado" em texto, na cor normal

#### Scenario: Posição do Open Finance
- **WHEN** o usuário toca num CDB que veio do Pluggy
- **THEN** o detalhe abre só para leitura, sem nenhuma ação de editar

#### Scenario: Erro ao salvar
- **WHEN** a API falha ao salvar
- **THEN** o painel continua aberto, mantém o que foi digitado e mostra o erro em linguagem simples

#### Scenario: Posições zeradas
- **WHEN** 3 posições estão zeradas
- **THEN** o rodapé diz que 3 posições zeradas não aparecem

#### Scenario: Erro
- **WHEN** a API falha
- **THEN** a tela mostra o erro em linguagem simples com "Tentar de novo"

#### Scenario: Celular estreito
- **WHEN** a largura é 320 px e um nome de investimento é longo
- **THEN** o nome é truncado, a taxa e o vencimento aparecem inteiros (quebrando a linha, se preciso), o saldo continua visível e não há rolagem horizontal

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

### Requirement: Composição em gráfico circular
O cartão do total MUST mostrar como ele se divide em um gráfico circular por vez: por tipo, o padrão, ou por instituição. O botão "Tipo | Instituição", dentro do cartão, MUST trocar o gráfico e a legenda. A legenda MUST trazer o nome, o valor em reais e o percentual do total de cada fatia, da maior para a menor. A fatia de uma instituição MUST somar as posições dela de todos os tipos, do Open Finance e manuais. Com até nove fatias, duas que se encostam, inclusive a última com a primeira, MUST ter cores que se distinguem nos dois temas, também para quem tem daltonismo. Com qualquer número de fatias, a cor MUST NOT ser a única identificação, e o nome de cada uma sempre aparece em texto. O cartão de cada tipo MUST levar a mesma cor da fatia dele. Uma fatia muito pequena MUST continuar visível no gráfico. As fatias MUST se abrir com animação quando o gráfico aparece na tela e deslizar da divisão antiga para a nova na troca, em até 300 ms. O mouse numa fatia, ou na linha dela na legenda, MUST destacar a fatia e mostrar o percentual e o nome no meio do gráfico; no celular, um toque MUST destacar e outro na mesma fatia MUST desfazer. Quando o sistema pede menos movimento, o gráfico MUST aparecer pronto, sem animação. O gráfico MUST ter um resumo em texto para leitor de tela. Com "Ocultar valores", os valores em reais da legenda MUST aparecer mascarados, e os percentuais continuam visíveis.

#### Scenario: Por tipo
- **WHEN** a renda fixa soma R$ 1.500,00, os fundos somam R$ 500,00 e a tela abre
- **THEN** o cartão do total mostra só o gráfico por tipo, com "Renda fixa" em R$ 1.500,00 e 75%, e "Fundos" em R$ 500,00 e 25%

#### Scenario: Instituição com mais de um tipo
- **WHEN** o Nubank tem um CDB de R$ 1.000,00 e um fundo de R$ 500,00, há uma posição manual da INCO de R$ 500,00 e o usuário escolhe "Instituição"
- **THEN** o gráfico por instituição toma o lugar do outro, com "Nubank" em R$ 1.500,00 e 75%, e "INCO" em R$ 500,00 e 25%

#### Scenario: Mouse numa fatia
- **WHEN** o mouse passa na fatia "Fundos", de 25%, ou na linha dela na legenda
- **THEN** a fatia ganha destaque, as outras ficam apagadas e o meio do gráfico mostra "25%" e "Fundos"; quando o mouse sai, tudo volta ao normal

#### Scenario: Toque numa fatia
- **WHEN** o usuário toca numa fatia no celular
- **THEN** ela ganha o mesmo destaque, e outro toque nela desfaz

#### Scenario: Gráfico ainda fora da tela
- **WHEN** a tela abre e o gráfico está mais abaixo, fora da parte visível
- **THEN** as fatias só se abrem quando ele aparece

#### Scenario: Menos movimento
- **WHEN** o sistema pede menos movimento
- **THEN** o gráfico aparece pronto e a troca é imediata

#### Scenario: Cores que se encostam
- **WHEN** um gráfico tem de 2 a 9 fatias, no tema claro ou no escuro
- **THEN** a distância entre as cores de cada par que se encosta é de pelo menos 8 na simulação de daltonismo e 15 na visão normal

#### Scenario: Fatia muito pequena
- **WHEN** um tipo tem 0,1% do total
- **THEN** a fatia dele aparece no gráfico e a legenda mostra "0,1%"

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** a legenda mostra "R$ ••••" no lugar de cada valor e mantém os percentuais

#### Scenario: Celular estreito
- **WHEN** a largura é 320 px
- **THEN** o botão, o gráfico e a legenda ficam um embaixo do outro, com o valor e o percentual inteiros e sem rolagem horizontal

### Requirement: Detalhe da posição do Open Finance
O detalhe de uma posição do Open Finance MUST abrir num painel só de leitura (folha no celular, janela no computador) com nome, subtipo, instituição, valor atual, a fatia da carteira, a taxa contratada, a taxa ao ano, a data da compra, o vencimento e o emissor. MUST mostrar a conta do rendimento por extenso: valor aplicado, rendimento bruto, imposto de renda, IOF e valor líquido; imposto de renda ou IOF zerado MUST NOT ocupar linha. Quando sobrar mais de 2 centavos entre o bruto menos os impostos e o líquido, a diferença MUST aparecer como "Outros descontos". Um dado que o banco não manda MUST NOT aparecer como zero: a linha some, e a falta do valor aplicado MUST ser explicada em uma frase. Título que paga juros periódicos MUST avisar que os juros já recebidos caíram na conta e não estão no rendimento. Título ligado ao IPCA MUST dizer que a taxa ao ano usa o IPCA dos últimos 12 meses. A rentabilidade de um fundo em 12 meses MUST vir com o equivalente em "% do CDI", menos quando for negativa, porque a comparação não faz sentido numa perda. Rendimento negativo MUST aparecer em vermelho; imposto e desconto, que sempre levam `−`, MUST ficar na cor normal. O painel MUST NOT ter ação de editar, resgatar ou excluir.

#### Scenario: Conta do rendimento
- **WHEN** um CDB tem R$ 9.000,00 aplicados, R$ 10.100,00 bruto, R$ 200,00 de IR, IOF zero e R$ 9.900,00 líquido
- **THEN** o painel mostra aplicado R$ 9.000,00, rendimento bruto + R$ 1.100,00, imposto de renda − R$ 200,00 e valor líquido R$ 9.900,00, sem linha de IOF

#### Scenario: Outros descontos
- **WHEN** o bruto é R$ 10.000,00, o IR é R$ 150,00, o IOF é zero e o líquido é R$ 9.830,00
- **THEN** o painel mostra "Outros descontos" com − R$ 20,00

#### Scenario: Fundo sem valor aplicado
- **WHEN** o usuário abre um fundo que rendeu 12% em 12 meses (85,7% do CDI) e não tem valor aplicado
- **THEN** o painel mostra "12% em 12 meses", "85,7% do CDI" e diz que o banco não informa quanto foi aplicado, sem mostrar rendimento

#### Scenario: Fundo que perdeu em 12 meses
- **WHEN** o usuário abre um fundo que rendeu −8,3% em 12 meses
- **THEN** o painel mostra "−8,3% em 12 meses" em vermelho, sem "% do CDI"

#### Scenario: Posição com perda
- **WHEN** o usuário abre uma posição com R$ 1.000,00 aplicados que hoje vale R$ 960,00
- **THEN** "− R$ 40,00" aparece em vermelho no rendimento

#### Scenario: Título que paga juros
- **WHEN** o usuário abre um CRI com juros semestrais
- **THEN** o painel avisa que os juros já recebidos caíram na conta e não entram no rendimento

#### Scenario: Tesouro IPCA+
- **WHEN** o usuário abre um Tesouro de IPCA mais 7,45%
- **THEN** o painel mostra "IPCA + 7,45%", a taxa ao ano e a frase que diz que ela usa o IPCA dos últimos 12 meses

#### Scenario: Fechar
- **WHEN** o usuário fecha o painel
- **THEN** a lista continua na mesma posição e o foco volta para a linha aberta

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** os valores em reais do painel aparecem mascarados e as taxas e percentuais continuam visíveis

### Requirement: Taxa e vencimento em português
A tela MUST escrever a taxa como no contrato, com até duas casas decimais: "108% do CDI", "100% da Selic", "CDI + 5%" (100% do indexador mais taxa fixa), "110% do CDI + 2%", "IPCA + 7,45%" e "12,5% a.a." (só taxa fixa). A taxa ao ano e os índices MUST usar o mesmo formato ("13,65% a.a."); num título só com taxa fixa, a taxa contratada já é a taxa ao ano, e a linha MUST mostrá-la uma vez só. O vencimento MUST aparecer com o mês e o ano ("Vence em set. 2029") e, passado o dia, como "Venceu em set. 2029", na cor normal. Rendimento, fatia, cobertura e "% do CDI" calculado MUST ter no máximo uma casa. IGP-M, dólar e euro MUST ter nome em português, e um indexador que o app não conhece MUST aparecer com o código, sem quebrar a tela. Um fundo com rentabilidade de 12 meses MUST mostrar "12% em 12 meses". Uma posição sem taxa e sem rentabilidade MUST mostrar só o que tem, sem separador solto.

#### Scenario: Pós-fixado
- **WHEN** a posição tem indexador `CDI` e percentual `108`
- **THEN** a linha mostra "108% do CDI"

#### Scenario: Inflação mais taxa fixa
- **WHEN** a posição tem indexador `IPCA`, percentual `100` e taxa fixa `7.45`
- **THEN** a linha mostra "IPCA + 7,45%"

#### Scenario: Prefixado
- **WHEN** a posição tem só a taxa fixa `12.5`
- **THEN** a linha mostra "12,5% a.a." uma vez só

#### Scenario: Título vencido
- **WHEN** uma posição de "CDI + 5%" venceu ontem, em março de 2028
- **THEN** a linha mostra "CDI + 5%" e "Venceu em mar. 2028", na cor normal, sem a taxa ao ano

#### Scenario: Sem taxa
- **WHEN** uma posição não tem taxa contratada nem rentabilidade de 12 meses
- **THEN** a linha mostra só subtipo e instituição, sem separador solto

