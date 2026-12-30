## Context

A tela Investimentos mostra posição e fatia. O `raw` de cada posição do Open Finance já traz bem mais: `amountOriginal` (aplicado), `amount` (bruto), `taxes` (IR), `taxes2` (IOF), `rate`, `rateType` e `fixedAnnualRate` (taxa contratada), `purchaseDate`, `dueDate`, `issuer`, `value` (preço unitário ou cota) e, nos fundos, `lastTwelveMonthsRate`. A sincronização valida e usa só cinco campos e sobrescreve o `raw`, então o valor aplicado e o preço unitário de ontem já não existem.

### Conferência com dados reais

Feita em 28/12/2026 na cópia local do backup de 19/12, só com contagens e percentuais (nenhum valor ou nome saiu da base):

| Pergunta | Resultado |
|---|---|
| Posições abertas com taxa contratada | 23 de 32, com 83% do saldo |
| Posições abertas com valor aplicado | 22 de 32, com 79% do saldo |
| O ganho informado bate com `taxa contratada × CDI oficial` desde a compra? | Sim em 18 de 20 CDBs, com diferença de até 0,01 ponto percentual |
| As duas exceções | Um CDB vem com valor aplicado zero. O outro diz ter sido comprado há 18 dias e tem ganho de mais de um ano; o preço unitário subiu junto, então quem está errada é a data |
| `bruto − IR − IOF = líquido` | 26 de 27 posições do Open Finance (com até 2 centavos de arredondamento). A exceção é um Tesouro IPCA+, com 0,17% a menos no líquido; deve ser a taxa de custódia da B3 |
| Fundos | 4 de 4 trazem a rentabilidade de 12 meses; nenhum traz valor aplicado nem data de compra |
| Ações, FIIs e ETFs | Nenhum |
| Selic e CDI por dia, desde dezembro de 2022 | Iguais em todos os 1.021 dias úteis |

No backup de 28/12, já com quatro posições novas da INCO, as posições manuais são 9 (8 da INCO e 1 da Binance) e somam 16% do saldo. Sem nada digitado nelas, "Rende por ano" e "Já rendeu" cobrem 78% da carteira cada um. Com a taxa nas da INCO e o valor aplicado nas nove, cobrem 90% e 94%. Nenhum título do Open Finance está vencido com saldo.

### Conferência depois de pronto

A API e o código do detalhe rodaram sobre uma cópia do backup de 28/12 já com a migration, com o CDI de 24/12 e o IPCA de novembro. Do outro lado, uma consulta SQL refez as contas direto do `raw`.

| Conferência | Resultado |
|---|---|
| Taxa ao ano da API igual à recalculada | 36 de 36 posições (23 com taxa) |
| Percentual do contrato contra a taxa calculada ÷ CDI, nas 21 posições de CDI | De 0,00 a 0,70 ponto de diferença, que é o efeito dos juros compostos acima de 100% |
| "Rende por ano" e "Já rendeu" | Iguais aos da consulta, com 77,5% de cobertura cada um |
| Conta do detalhe | Fecha nas 23 posições com valor aplicado, com até 2 centavos de arredondamento. Cinco são de um banco com os valores mantidos: o `raw` delas diz "resgatada", então ficam sem bruto e impostos e mostram só "Rendimento" até o banco voltar a mandar. Nenhuma precisou de "Outros descontos" |

## Goals / Non-Goals

**Goals:**
- Dizer quantos por cento ao ano a carteira rende hoje, e quanto isso é do CDI.
- Dizer quanto cada posição e a carteira já renderam, em reais e em percentual.
- Nunca mostrar uma taxa inventada: o que não dá para calcular aparece como ausente, e a tela diz quanto da carteira cada número cobre.
- Parar de perder, todo dia, o valor aplicado e o preço unitário.

**Non-Goals:**
- Rentabilidade mês a mês, alocação, movimentações, cotações, proventos, taxa líquida de imposto e valor atual de posição manual calculado pela taxa (veja "Fora do escopo" na proposta).

## Decisions

### 1. A taxa ao ano vem do contrato, nunca do ganho anualizado

"Rende por ano" é o que foi contratado aplicado ao índice de hoje. O ganho desde a compra aparece ao lado, como ganho, sem virar taxa.

**Por quê:** anualizar o ganho exige uma data de compra confiável, um aporte só e nenhum pagamento no meio. Nos dados reais isso falha em quatro casos: a data errada do CDB acima viraria mais de 3.000% ao ano; o Tesouro com várias compras tem a data da primeira e o dinheiro de todas; o CRI paga juros semestrais, então o ganho não acumula na posição; e um título de poucos dias dá um número sem sentido.

**Alternativas descartadas:**
- `annualRate` e `amountProfit` do Pluggy: a documentação diz que vêm nulos no Open Finance, e é o que os dados mostram.
- Taxa interna de retorno a partir das transações de "Aplicação e resgate": exigiria ligar cada transação ao título certo, e nada no dado faz essa ligação.

### 2. Fórmulas da taxa ao ano

| Contratado | Taxa ao ano |
|---|---|
| `p`% do CDI ou da Selic, mais `f`% fixo | `(1 + d × p)^252 × (1 + f) − 1`, com `d` = taxa do último dia guardado |
| `p`% do IPCA, mais `f`% fixo | `(1 + i × p) × (1 + f) − 1`, com `i` = IPCA dos 12 últimos meses publicados |
| Só taxa fixa (prefixado) | `f` |
| IGP-M, dólar, euro, ou índice ainda não guardado | nula |

252 é a convenção de dias úteis do mercado. O percentual entra na taxa **diária**, como os bancos fazem (é a conta que bateu em 18 de 20 CDBs). Por isso 110% do CDI, com o CDI a 13,65%, dá 15,11%, e não 15,02%. O IPCA futuro ninguém sabe: vale o dos últimos 12 meses, e o detalhe da posição diz isso.

**Posição vencida não tem taxa ao ano:** o prazo combinado acabou. Na prática isso vale para a posição manual, que continua na lista até você encerrar. Ela sai da média, a linha diz "Venceu em mar. 2028" e o saldo continua no total. Se o prazo foi prorrogado, basta mudar o vencimento.

Os cálculos são funções puras em `modules/investments/investment-returns.ts`, sem banco nem rede.

### 3. A taxa da carteira só soma taxa contratada

`Σ(saldo × taxa ao ano) ÷ Σ saldo`, só das posições abertas com taxa ao ano. A cobertura é o saldo delas sobre o total. O que decide é ter taxa contratada, não o tipo nem a origem: as posições da INCO estão cadastradas como Fundos e entram quando você digita a taxa.

- **A rentabilidade passada dos fundos fica de fora da média.** O número deles é o resultado dos últimos 12 meses, não uma taxa. Nos dados reais, dois fundos com 2,6% do saldo renderam muito acima do resto, e somar os fundos levaria a média de 14,2% para 15,2%: a carteira pareceria render mais do que rende.
- **"% do CDI" é calculado na taxa diária:** `((1 + taxa)^(1/252) − 1) ÷ d`. Assim uma carteira com um único CDB de 110% do CDI mostra 110%, e não 110,7%.
- **Peso pelo saldo líquido**, o mesmo número que a tela mostra. Pesar pelo bruto muda a terceira casa decimal.

### 4. "Já rendeu" é o saldo líquido menos o aplicado

`balance_cents − applied_cents`, e o percentual sobre o aplicado. Na carteira, a soma dos dois lados, só das posições com valor aplicado, com a cobertura. É líquido porque o total da tela é líquido: aplicado + rendimento = valor atual, e a conta fecha na mão. Na posição manual, o valor atual é o que você digitou. O bruto e os impostos aparecem no detalhe.

- Conta desde cada aplicação, não desde janeiro: na virada do ano o número continua de onde está. Por isso a tela diz "desde a aplicação".
- Valor aplicado zero ou ausente não gera ganho: "sem valor aplicado" não é "rendeu 100%".
- Título que paga juros (`paysCoupon`) mostra o ganho com o aviso de que os juros já recebidos caíram na conta e não estão nesse número.
- Resgate parcial não distorce o percentual: nos CDBs, o ganho pelo valor é igual ao ganho pelo preço unitário.

### 5. Fundos: 12 meses contra o CDI de 12 meses

O item traz `lastTwelveMonths` com o percentual do Pluggy e a razão entre ele e o CDI acumulado nos 12 meses até o último dia guardado. Só há CDI de 12 meses quando existe um dia guardado antes do começo desse período. Aqui a razão é entre os acumulados, como nas lâminas dos fundos. A documentação do Pluggy diz que esse campo vem nulo no Open Finance, mas ele vem preenchido nos quatro fundos: é um campo que pode sumir, e a tela funciona sem ele.

### 6. Índices do Banco Central num módulo próprio

`modules/market-indices/` tem o `BcbClient` (único ponto que fala com o Banco Central, como o `PluggyClient` com o Pluggy), o repository e o service com `refresh()` e `currentRates()`. O `fetch` é injetado, como no `HealthcheckPinger`; os testes nunca chamam a API real.

- **Séries do SGS:** CDI por dia (12), Selic por dia (11) e IPCA por mês (433), em `https://api.bcb.gov.br/dados/serie/bcdata.sgs.{série}/dados?formato=json&dataInicial=…&dataFinal=…`. API pública, sem chave. O endereço é uma constante, então não há variável de ambiente nova.
- **Janela fixa de 18 meses em toda sincronização, com upsert.** São cerca de 780 linhas pequenas. Não há "de onde parei" para guardar: se o servidor ficar um mês parado, a próxima execução preenche o buraco sozinha. 18 meses cobrem os 12 do IPCA mesmo antes de o mês sair.
- **Tabela `market_indices`:** `code` (`text` + `CHECK` em `CDI`, `SELIC`, `IPCA`), `date`, `percent` (`numeric(12,8)`, como o Banco Central publica) e chave primária (`code`, `date`).
- **A data do índice sempre aparece na tela**, então um índice parado é visível sem precisar de alerta.

**Alternativas descartadas:** guardar só o valor atual (não permitiria o CDI de 12 meses nem a próxima change); a série 4389, já anualizada (a diária dá as duas contas); usar o CDI no lugar da Selic (hoje são iguais, mas são índices diferentes e uma série a mais não custa nada); chamar o Banco Central do front (o navegador só fala com o Valora).

### 7. Um passo a mais na sincronização, isolado

Ordem: bancos → fotos das posições manuais → **índices** → alertas. As três séries são pedidas em paralelo, cada uma com até 10 s. Uma série que falha não impede as outras, e nenhuma falha muda o resultado dos bancos nem impede os alertas: fica só o log com o código do índice e o tipo do erro, o mesmo tratamento das fotos manuais.

### 8. Colunas próprias, lidas com tolerância

Colunas novas em `investments`, todas nulas: `applied_cents`, `gross_cents`, `income_tax_cents`, `iof_cents`, `indexer`, `indexer_percent`, `fixed_annual_percent`, `last_twelve_months_percent`, `purchase_date`, `due_date`, `issuer_name` e `pays_coupon`. As de dinheiro são centavos em `bigint`; as de percentual são `numeric` lido como número. A conversão de reais para centavos continua só no `PluggyClient`, e as datas usam a regra que já existe para a data da compra parcelada (dia puro em UTC; com hora, o dia em São Paulo).

**Formato inesperado num desses campos vira nulo e não derruba o banco.** A regra "resposta inválida faz o banco falhar" continua para os campos que já eram obrigatórios. Um emissor em formato novo não pode impedir o saldo de ser gravado.

**Preenchimento na migration**, a partir do `raw`, como já foi feito com `subtype` e `purchase_date`: a tela funciona logo depois do deploy. O SQL confere o tipo do JSON antes de converter, porque uma migration que falha impede o backend de subir. Num banco com valores mantidos, o `raw` já diz que tudo foi resgatado, com bruto zero: ali o bruto e os impostos ficam nulos, e o aplicado, a taxa e as datas, que continuam certos, são preenchidos (conferido em 29/12/2026 nas 8 posições mantidas do backup de 28/12).

**Alternativa descartada:** ler do `raw` na hora da consulta. A conversão para centavos sairia do `PluggyClient`, e o "Baixar meus dados" não traria os campos.

### 9. A foto diária guarda o que não volta

`investment_snapshots` ganha `applied_cents`, `gross_cents` e `unit_price` (`numeric(20,8)`), nulos nas fotos antigas. O preço unitário não é usado nesta change. Ele entra agora porque a rentabilidade mês a mês é `preço de hoje ÷ preço do início do mês`, sem ser afetada por aporte nem resgate, e o valor de um dia que não foi guardado se perde (regra 7 do `CLAUDE.md`). O preço unitário é uma cota com até 8 casas, não um valor em dinheiro para somar: por isso não é centavos, e a API não o expõe.

Posição zerada (a que sumiu do banco, a do "Resgatei tudo" e a manual encerrada) grava a foto sem valor aplicado nem preço; nas do banco, o bruto é `0`. Com o aplicado, a foto pareceria uma perda de 100%.

### 10. Posição manual: valor aplicado, taxa e vencimento digitados

`POST` e `PATCH /investments` aceitam três campos opcionais, gravados nas mesmas colunas das posições do banco. Assim a posição manual entra nas mesmas contas, sem caso especial. No `PATCH`, `null` remove o campo.

- **`appliedCents`:** a soma do que foi colocado, inteiro maior que zero. Quem faz um aporte novo atualiza o aplicado e o valor atual.
- **`contractedRate`:** o mesmo objeto da resposta, sempre inteiro, num de quatro formatos: percentual do CDI, CDI + taxa, IPCA + taxa ou prefixada. Você digita um número só, e todo formato aceito cabe de volta no formulário; por isso "110% do CDI + 2%" é recusado. Os limites (500% do CDI, 100% ao ano) pegam o erro de digitar 1500 no lugar de 15,00.
- **`dueDate`:** distingue as linhas e diz até quando a taxa vale (decisão 2). Pode já ter passado, porque uma oferta pode atrasar.

**Por quê:** as ofertas da INCO têm taxa e prazo combinados, como um CDB. Sem esses campos, os dois números da tela param em 78% da carteira; com eles, podem chegar a 90% e 94%. Cripto não tem taxa, então a posição da Binance entra só em "Já rendeu".

**O valor atual continua digitado.** Parte das ofertas da INCO paga juros todo mês ou devolve o dinheiro em parcelas ([idinheiro](https://www.idinheiro.com.br/investimentos/inco-investimentos/), conferido em 28/12/2026), e um saldo calculado pela taxa levaria um número errado para o patrimônio. Nessas ofertas o valor aplicado fica em branco: `valor atual − aplicado` não enxerga o que já caiu na conta e mostraria ganho zero ou perda. Elas entram assim mesmo em "Rende por ano".

**Alternativas descartadas:**
- Um campo de texto ("CDI + 5%"): o app teria que interpretar o que foi escrito, e um erro de leitura viraria uma taxa errada.
- Registrar cada juro ou parcela recebida: seria um extrato de investimento feito à mão.
- Preço automático de cripto: precisa da quantidade de cada moeda e de um serviço externo. Continua adiado em `docs/08-revisao-e-proximas-fases.md`.
- Selic no formulário: hoje ela é igual ao CDI (veja a conferência acima), e "% do CDI" resolve.

### 11. API: tudo no `GET /investments`

Os campos do detalhe vêm em cada item: são poucas dezenas de posições, e abrir o painel não precisa de outra consulta.

```jsonc
{
  "totals": {
    "totalCents": 2000000, "positionsCount": 4, "closedCount": 1,
    "annualRate": { "percent": 14.14, "cdiPercent": 103.3, "coveragePercent": 75 },   // ou null
    "gain": { "cents": 100000, "percent": 7.1, "coveragePercent": 75 }                // ou null
  },
  "marketRates": {
    "cdi": { "annualPercent": 13.65, "date": "2026-12-24" },          // ou null
    "ipca": { "twelveMonthsPercent": 4.83, "month": "2026-11" }       // ou null
  },
  "groups": [{ "type": "FIXED_INCOME", "items": [{
    // campos de hoje, mais:
    "contractedRate": { "indexer": "CDI", "indexerPercent": 108, "fixedAnnualPercent": null },  // ou null
    "annualRatePercent": 14.82,                                       // ou null
    "lastTwelveMonths": null,                                         // ou { "percent": 12, "cdiPercent": 85.7 }
    "appliedCents": 900000, "gain": { "cents": 90000, "percent": 10 },
    "grossCents": 1010000, "incomeTaxCents": 20000, "iofCents": 0,
    "purchaseDate": "2026-02-20", "dueDate": "2029-03-15",
    "issuerName": "Banco Exemplo S.A.", "paysCoupon": false
  }] }],
  "heldConnections": []                                             // como hoje
}
```

O cadastro manual manda a taxa no mesmo formato da resposta:

```jsonc
// POST /investments: os três últimos são opcionais
{
  "name": "Oferta INCO", "institutionName": "INCO", "type": "MUTUAL_FUND", "balanceCents": 2500000,
  "appliedCents": 2400000,
  "contractedRate": { "indexer": "CDI", "indexerPercent": 100, "fixedAnnualPercent": 5 },
  "dueDate": "2028-03-15"
}
```

`InvestmentsService.overview()`, que o patrimônio usa, continua sem depender dos índices. A rota usa `view()`, que já junta os bancos com valores mantidos e passa a juntar também as taxas.

### 12. Tela

A construção usa as skills `frontend-design` e `ui-ux-pro-max`, e o Design System vence.

- **Cartão "Investimentos":** o total e mais dois números, a taxa ao ano ("14,14% a.a.") e quanto já rendeu ("+ R$ 1.000,00"). Cada um tem uma linha de contexto ("103,3% do CDI · Bruto", "+ 7,1% desde a aplicação") e a parte da carteira que cobre (some quando é 100%). O "a.a." e o "desde a aplicação" já dizem o que cada número é, então os nomes "Rende por ano" e "Já rendeu" ficam só para leitor de tela. Por último, uma linha pequena com o CDI de hoje e o IPCA de 12 meses, com a data. Um número que não dá para calcular não aparece.
- **O cartão guarda o desenho que a tela já tinha:** o total em cima, a composição embaixo e "Maiores posições" ao lado a partir de 1024 px. Só entram os dois números novos, entre um e outro, e a barra por tipo vira um gráfico circular (decisão 13). Uma versão anterior alargava o cartão, punha os três números lado a lado e tirava a composição de dentro dele. Ninguém tinha pedido, e o usuário recusou.
- **Textos curtos:** "Bruto" no lugar de "antes do imposto de renda" e "a.a." no lugar de "ao ano", em toda a tela. No detalhe, nem o "Bruto" aparece.
- **Linhas (`ValueRow`, sem componente novo):** nome; subtipo e instituição; taxa contratada, taxa ao ano e vencimento, que no celular quebram a linha em vez de serem cortados. Num prefixado, a taxa aparece uma vez só. À direita, o saldo e, embaixo, quanto já rendeu, em `positive` no ganho e em `destructive` na perda. A fatia do total vai para o detalhe (na posição manual, para o painel de edição), para não haver dois percentuais lado a lado. A posição manual mostra os mesmos dados, mais o selo "Manual" e "Atualizado em…" numa linha própria.
- **Painel da posição manual:** "Atualizar valor" continua o primeiro campo, com o foco. Os três campos opcionais formam um grupo depois do tipo, com uma frase que diz para que servem. A taxa é uma lista suspensa ("Sem taxa", "% do CDI", "CDI +", "IPCA +", "Prefixada") com o percentual ao lado, em teclado decimal; sem taxa, o percentual não aparece. O vencimento usa o campo de data que Metas já tem. Na edição, a fatia da carteira vai na descrição do painel e o rendimento, embaixo do valor aplicado.
- **Maiores posições:** ganha a taxa na linha de contexto; o resto não muda.
- **Detalhe:** o mesmo painel de leitura da compra parcelada (`Sheet` no celular, `Dialog` no computador). A conta aparece por extenso: aplicado, rendimento bruto, IR, IOF, valor líquido. Imposto zerado não ocupa linha, e a diferença que sobrar (como a taxa de custódia do Tesouro) aparece como "Outros descontos", para a conta sempre fechar. Um fundo que perdeu em 12 meses não mostra a comparação com o CDI: "−58,6% do CDI" não diz nada.
- **Casas decimais:** taxas (contratada, ao ano e índices) com até duas; rendimento, fatia e "% do CDI" calculado com uma. A API manda cada número com as casas que a tela mostra, para não arredondar duas vezes: 13,746% viraria 13,75% na API e 13,8% na tela.
- **Perda é vermelha** (`destructive`), com `−`: a posição, a carteira e a rentabilidade de 12 meses de um fundo. A primeira versão usava a cor normal, como numa despesa. A diferença é que despesa é a maior parte das transações, e investimento com perda é a exceção que pede atenção. Impostos e descontos continuam na cor normal, e a variação do patrimônio também, porque ela mistura rendimento com gasto do mês.

**Alternativa descartada:** tabela com colunas no computador, como nos sites de carteira. Os cartões por tipo ficam em duas colunas e a tabela não cabe em meia largura; a linha mostra os mesmos dados em qualquer tela.

### 13. Um gráfico circular por vez, dentro do cartão do total

O botão "Tipo | Instituição" troca o gráfico, que toma o lugar da barra por tipo, no mesmo ponto do cartão. É o mesmo controle do "6 meses | 12 meses" do patrimônio, logo acima. Os dois gráficos usam o mesmo componente: um anel em SVG e a legenda em texto (nome, valor e percentual).

Quando cabe, o anel fica à esquerda e o botão com a legenda à direita, como no moodboard. Em cartão estreito (menos de 28 rem de conteúdo), vêm um embaixo do outro: botão, anel e legenda. Na troca, o botão e o anel não saem do lugar; só a legenda cresce ou encolhe.

**As animações** respeitam os limites do Design System (300 ms na entrada, até 200 ms na resposta ao mouse):
- **Ao abrir,** as fatias crescem a partir do alto, no sentido do relógio, em 300 ms. A animação espera metade do anel aparecer na tela: o patrimônio vem antes, então no celular ela passaria sem ninguém ver. O skeleton do patrimônio passa a ter a altura do cartão pronto. Ele era de 128 a 258 px mais baixo, e a tela descia quando o valor chegava, às vezes com o anel já se abrindo.
- **Na troca,** cada arco desliza da divisão antiga para a nova em 300 ms. Para isso o anel mantém sempre a mesma quantidade de arcos, a do gráfico com mais fatias. O arco que sobra encolhe no fim da volta em vez de sumir.
- **Com o mouse** numa fatia ou na linha dela na legenda, a fatia engrossa, as outras ficam apagadas e o meio do anel mostra o percentual e o nome, em 200 ms. No celular, um toque destaca e outro desfaz. Trocar de gráfico também desfaz.
- **Com "reduzir movimento"** ligado no sistema, o gráfico aparece pronto e a troca é imediata. O destaque continua, sem transição.

**As cores.** Numa barra, só as cores vizinhas na ordem se encostam, e a paleta garante esses pares. Num círculo, a última fatia também encosta na primeira. Com os slots em sequência, 3, 5 e 7 fatias fechariam com o verde ao lado da oliva, do âmbar ou da terracota, que o daltonismo confunde (distância de 3,6 a 5,3, com mínimo de 8). Foram testadas todas as ordens possíveis. Para cada quantidade vale uma que passa nos dois temas e fica o mais perto possível da sequência normal:

| Fatias | Slots, na ordem | Pior par: daltonismo / visão normal |
|---|---|---|
| 2 | 1, 2 | 13,0 / 30,0 |
| 3 | 1, 2, 4 | 9,3 / 21,2 |
| 4 | 1, 2, 3, 4 | 13,0 / 21,2 |
| 5 | 1, 2, 4, 5, 6 | 9,3 / 22,6 |
| 6 | 1, 2, 3, 4, 5, 6 | 13,0 / 25,0 |
| 7 | 1, 2, 3, 4, 5, 8, 6 | 10,0 / 19,9 |
| 8 | 1, 2, 3, 4, 5, 8, 7, 6 | 13,0 / 20,8 |

Da nona fatia em diante vale o cinza de "Outros". Um teste refaz a conta com as cores do CSS, então mudar um token sem conferir o círculo quebra o teste.

**O resto:**
- **A soma por instituição é feita no front.** Todas as posições já vêm na resposta, cada uma com a instituição e o saldo. Um campo novo na API repetiria o que ela já manda.
- **O fundo é o `secondary`** do cartão do total. No tema claro, os slots 2, 4, 6 e 8 e o cinza de "Outros" ficam entre 2,71:1 e 2,86:1 sobre ele, abaixo de 3:1; no escuro, só o slot 7, com 2,97:1. É aceitável aqui porque nenhuma fatia depende da cor: a legenda traz o nome, o valor e o percentual de todas. A barra antiga já usava estas cores sobre este fundo.
- **Fatia mínima:** uma fatia com menos de 1,5% é desenhada com 1,5%, para não sumir no espaço de 2 a 3 px entre as vizinhas. A legenda mostra o percentual certo.
- **Sem caixa flutuante:** o meio do anel, que estaria vazio, mostra a fatia em destaque sem cobrir o gráfico nem sair do cartão no celular.

**Alternativas descartadas:**
- Os dois gráficos ao mesmo tempo, cada um no próprio cartão. Foi a primeira versão: mudava o desenho da tela e enchia o topo de informação. O usuário pediu um por vez, dentro do cartão.
- O `Pie` do Recharts: o anel são poucas linhas de SVG, sem medir a tela e sem um tooltip que sairia do cartão no celular.
- Juntar as fatias pequenas em "Outras": o pedido é ver o percentual de cada instituição.
- Um tom de verde para cada fatia: a cor repetiria a ordem que o tamanho já mostra, e os tons claros não chegam a 3:1 sobre o branco.

## Risks / Trade-offs

- [A taxa é a de hoje e muda com o CDI] → a tela diz "a.a." com a data do CDI no mesmo cartão, e nunca promete rendimento futuro.
- [O IPCA dos últimos 12 meses pode não se repetir] → o detalhe dos títulos IPCA+ diz que a taxa usa esse número.
- [Fatia de círculo é mais difícil de comparar que barra] → a legenda vem da maior para a menor, com o percentual de cada uma, e "Maiores posições" continua em barras.
- [Uma posição nova pode mudar a ordem e a cor de um tipo] → a cor só marca; o nome está sempre na legenda e no cartão do tipo.
- [Nenhum número cobre 100% da carteira] → a cobertura aparece ao lado de cada um, e o detalhe diz por que uma posição ficou de fora.
- [O banco manda data de compra errada] → a data é só exibida e nunca entra em conta.
- [Um banco muda o sentido de `rate`, por exemplo 1,1 em vez de 110] → a conferência no fim da change compara a taxa calculada com a contratada de cada posição; o detalhe mostra as duas.
- [Banco Central fora do ar no primeiro dia] → "Rende por ano" não aparece até a primeira atualização; o resto da tela funciona. Rodar a sincronização de novo resolve.
- [Mais 780 linhas regravadas por sincronização] → irrelevante para o PostgreSQL; a tabela cresce cerca de 520 linhas por ano.
- [Aplicado manual desatualizado depois de um aporte] → o texto do campo explica que é a soma do que foi colocado; os dois valores são editados no mesmo painel.
- [Valor atual manual antigo: a taxa está certa, mas o rendimento está atrasado] → "Atualizado em" e "Desatualizado" continuam na linha.
- [Oferta que paga juros ou parcelas com o valor aplicado preenchido mostraria ganho menor que o real] → o texto do campo manda deixar em branco nesse caso; a taxa continua valendo.
- [Taxa digitada errada distorce a média da carteira] → os limites barram o erro grosso, e a linha mostra a taxa digitada ao lado da taxa ao ano calculada.
- [Posição manual vencida que você esqueceu de encerrar conta duas vezes: nela e na conta que recebeu o dinheiro] → a linha passa a dizer "Venceu em…"; encerrar continua sendo uma decisão sua.

## Migration Plan

1. Gerar a migration com `npm run db:generate` e acrescentar o preenchimento a partir do `raw`. Ela só soma colunas nulas e uma tabela.
2. Deploy normal por `infra/scripts/deploy.sh` (faz backup antes).
3. Tocar em "Sincronizar" uma vez: é o que carrega os índices e grava a primeira foto completa.
4. Os grupos de tarefas 1 a 3 (banco, índices e sincronização) não mudam a tela e podem ir a produção antes dos outros, para o histórico começar mais cedo.
5. Voltar versão: `deploy.sh <ref>`. As colunas e a tabela a mais não atrapalham a versão anterior.

## Open Questions

Nenhuma que impeça de começar. Duas ficam para as próximas changes: se os seus bancos preenchem o endpoint de movimentações do Pluggy (só dá para conferir com os dados reais) e se vale mostrar a taxa já descontada do imposto.
