## Context

Hoje cada parcela é uma transação solta. `installment_number` e `installment_total` são gravados, a lista mostra o selo "1/3" e o detalhe mostra "Parcela 1 de 3". A única visão agregada é `projectFutureInstallments` (`backend/src/modules/credit-card-bills/installment-projection.ts`), que agrupa por descrição e total de parcelas e soma as parcelas restantes pelo mês da data de cada uma.

O que os dados reais mostram (consultas só de leitura na produção em 21/12/2026 e na cópia local `valora_prod_copy` de 19/12):

- São 20 parcelas em 8 compras (a primeira contagem dizia 9, porque a data em UTC dividia uma compra em duas), todas no cartão GOLD final 1967 (Inter). O cartão virtual 9712 aparece em `creditCardMetadata.cardNumber`, mas a conta é a mesma.
- `creditCardMetadata.purchaseDate` vem em todas as parcelas, é igual em todas as parcelas da mesma compra, e o `date` avança cerca de um mês por parcela.
- `billForecastDate` **não** é o mês da fatura: em 10 das 20 parcelas ele é o mês da data da parcela, enquanto a fatura do ciclo vence no mês seguinte, e em 1 ele não vem. A compra mais nova ("MC SURPREENDA", 17/12) é a única em que ele bate.
- As faturas do GOLD fecham no dia 10 ou 11 e vencem no dia 18. Pela regra de ciclo que já existe (do dia seguinte ao fechamento até o próximo fechamento, inclusive), cada parcela cai na fatura com o primeiro `closing_date` igual ou posterior à data dela. A tarefa 2.6 confere isso somando, na cópia local, as parcelas de cada fatura contra o total dela.
- O limite usado informado pelo banco (`disaggregatedCreditLimits.usedAmount` = 392,04) é a compra inteira, as 3 parcelas, e não só a da fatura atual.
- Nenhuma transação manual tem parcela.

As telas de outro app que o usuário mandou serviram de referência de conteúdo (total, progresso, pago e falta, linha do tempo, compromisso por mês, filtro por cartão). Elas mostram a mesma 1ª parcela em dezembro numa tela e em janeiro na outra, então nenhuma data delas foi usada.

## Goals / Non-Goals

**Goals:**
- Uma compra parcelada com total, pago, falta, parcelas pagas e mês da última parcela, calculados na leitura.
- Cada parcela na fatura certa, com o mês estimado marcado quando a fatura não está gravada.
- O compromisso futuro por mês de fatura, o total que falta e o limite ocupado por cartão.
- Uma regra só de parcelas, usada pela tela de Faturas e pela tela Parcelamentos, para as duas nunca discordarem.
- Corrigir o D3 (duas compras iguais viram uma).

**Non-Goals:**
- Renda comprometida, fluxo de caixa, simulação e melhor dia de compra (Fase 5).
- Tratar estorno ou cancelamento de compra parcelada.
- Usar a compra parcelada na projeção do fim do mês, que continua descontando a fatura, já com as parcelas dela.

## Decisions

### 1. Compras calculadas na leitura, sem tabela nova

As compras são montadas por funções puras sobre as parcelas lidas numa consulta, como as parcelas futuras e o valor pago da fatura. Uma tabela `installment_purchases` exigiria manter o agrupamento na sincronização, com o risco de ficar velho quando a pendente vira postada ou quando a fatura é paga.

São poucas linhas (20 parcelas em 13 meses; mesmo com 5 cartões, algumas centenas), então montar tudo e paginar em memória é barato.

- *Alternativa:* tabela preenchida na sincronização. Foi recusada: dois lugares com a mesma verdade e uma migração de dados a mais.

### 2. Coluna `purchase_date` em vez de ler o `raw` na consulta

A data da compra é a chave do agrupamento e vale uma coluna, como `installment_number`. O `PluggyClient` faz a conversão para o dia em São Paulo, e a migration preenche o histórico a partir do `raw`, que já guarda tudo (regra 5). Ler `raw->'creditCardMetadata'` nas consultas espalharia o formato do Pluggy fora do `PluggyClient`.

- *Chave:* cartão + `purchase_date` + `description_normalized` + `installment_total`. O valor fica fora, porque as parcelas variam em centavos (60,00 e 59,98).
- *Sem `purchase_date`:* volta à chave antiga (cartão + descrição + total). Não acontece nos dados de hoje, mas um conector sem o campo continua funcionando como antes.
- *Pendente e postada da mesma parcela:* vale a postada. A troca de pendente por postada (`pending-replacement.ts`) normalmente já apaga a pendente, mas a regra protege a janela entre as duas.

### 3. Fatura pelo ciclo, não pelo `billForecastDate`

A fatura de uma parcela é a do cartão com o menor `closing_date` igual ou posterior à data da parcela, o mesmo ciclo de `applyCardPayments`. Os meses sem fatura gravada (as parcelas previstas e a fatura em aberto) usam um calendário estimado: o dia do último fechamento e o dia do último vencimento conhecidos, repetidos mês a mês (com o último dia do mês quando o dia não existe). O resultado sai com `isEstimated`. Cartão sem nenhuma fatura com fechamento cai no mês da data da parcela, também estimado.

- *Alternativa:* `billForecastDate`. Foi recusada: nos dados reais ele erra a fatura em metade das parcelas.
- *Alternativa:* o vencimento da conta (`balanceDueDate`). Foi recusada: a própria spec de faturas registra que ele vive desatualizado.

A regra fica num arquivo puro, `bill-cycle.ts`, no módulo novo, com `assignBill(chargeDate, billCalendar)`. O `credit-card-bills` passa a chamá-la.

### 4. Parcela paga pela situação da fatura

"Paga" quer dizer o que o usuário entende: a fatura em que a parcela caiu foi paga. É a situação `paid` que `credit-card-bills` já calcula (`billStatus` com `applyCardPayments` e o débito na conta). Sem fatura gravada, a parcela conta como paga quando o vencimento estimado passou, porque o Valora não tem como saber mais que isso. Parcelas anteriores ao histórico contam como pagas: as faturas delas são mais velhas que tudo o que o Valora guarda.

Para isso, o `CreditCardBillsService` expõe um método que devolve as faturas de cada cartão já com a situação efetiva (`billsWithStatus(accountIds, today)`). Os dois módulos usam esse método, sem reescrever a regra de pagamento.

### 5. Módulo `installment-purchases`

```
backend/src/modules/installment-purchases/
  installment-purchases.routes.ts      Controller: Zod nos parâmetros, DTOs na saída
  installment-purchases.service.ts     junta repositório, faturas e funções puras
  installment-purchases.repository.ts  parcelas dos cartões visíveis de bancos ativos (uma consulta)
  purchase-grouping.ts                 chave, uma parcela por número, compras
  bill-cycle.ts                        calendário de faturas, real e estimado
  installment-schedule.ts              parcelas previstas e anteriores ao histórico, situação, totais
  commitment.ts                        meses, total que falta, limite por cartão
```

- `credit-card-bills.service.ts` troca `projectFutureInstallments` por `installment-schedule.ts` + `bill-cycle.ts` e filtra só as parcelas `projected`. O `installment-projection.ts` antigo é apagado, junto com os testes dele (os cenários migram para os testes novos).
- `installmentPurchaseId` na lista de transações: o `TransactionsService` pede ao `InstallmentPurchasesService` o mapa transação → compra só para os ids da página que têm `installment_total > 1`, com uma consulta das parcelas daqueles cartões. Nada de N+1.
- Rotas: `GET /installment-purchases` (paginada, `page`, `limit`, `status`, `accountId`), `GET /installment-purchases/summary` (sem paginação: no máximo 12 meses e 5 cartões, outra exceção consciente) e `GET /installment-purchases/:id`.

O id da compra é o id da transação da menor parcela recebida. Ele é estável enquanto essa parcela existir: quando a parcela 1 chega depois de uma pendente, o id passa a ser o dela, e a URL antiga continua funcionando, porque o detalhe aceita o id de qualquer parcela.

O resumo (`commitment.ts`) olha só as compras em andamento, também na soma por mês: uma compra quitada na fatura deste mês sai da barra do mês, porque não compromete mais nada. Dentro de uma compra em andamento, a parcela já paga do mês atual continua na soma.

### 6. Tela e navegação

- **Lugar:** área própria "Parcelamentos" (`/parcelamentos`) no grupo "Planejamento", depois de Metas, com o ícone `layers` (o mesmo de "Parcelas futuras"). No outro app, "Parcelas" é uma aba de cada cartão. No Valora, a pergunta "quanto ainda devo em parcelas?" atravessa os cartões, e a tela de Faturas é por cartão. O filtro "Cartão" e o link "Ver parcelamentos" da tela de Faturas cobrem a visão de um cartão só.
- **Hierarquia** (Design System, "Hierarquia dos cartões"):
  - herói `DataCard tier="hero"` com "Falta pagar em parcelas", porque é a resposta principal da tela;
  - abaixo, dois cartões de apoio lado a lado a partir de 1024 px: "Comprometido por mês", na lista de barras numa cor só já usada em `future-installments.tsx`, e "Limite ocupado por parcelas", com uma `ValueRow` por cartão;
  - depois, o filtro e a lista.
  - O "Comprometido em dezembro" do outro app vira a primeira barra da lista, porque um segundo número grande competiria com o herói.
- **Linha da compra:** `ValueRow` com `onSelect`, ou uma variante dela com a barra de progresso, sem card dentro de card. A barra usa o trilho e o preenchimento `primary`, nunca as cores de status de orçamento, porque não há estouro numa parcela.
- **Detalhe:** o mesmo `Sheet`/`Dialog` do detalhe da transação, com uma rolagem só.
  - A linha do tempo horizontal do outro app virou uma **lista vertical**. Com até 24 parcelas, os pontos não cabem em 320 px sem rolagem horizontal, que o Design System proíbe, e a lista vertical lê melhor no leitor de tela.
  - Situação com ícone e texto: `circle-check` "Paga", `receipt` "Na fatura", `circle-dashed` "Prevista", `history` "Antes do histórico".
  - O total aparece como despesa, `− R$ 392,04` na cor normal, pela regra de valores (o outro app mostra sem sinal).
- **Menu em tela baixa:** com o item novo, o menu inteiro passou a precisar de 832 px na base de 16 px. A variante `short` (`globals.css`) vale até 780 px de altura, como antes, e agora até 835 px abaixo de 1024 px de largura ou com toque. No computador com mouse (base de 14 px) o menu precisa de cerca de 730 px, e o limite não mudou.
- **Skills:** `/frontend-design:frontend-design` e `/ui-ux-pro-max` carregadas antes das tarefas de tela, sempre abaixo do Design System.

## Risks / Trade-offs

- [O fechamento estimado erra perto do dia de corte; o GOLD fechou nos dias 10 e 11] → As parcelas de faturas não gravadas saem marcadas como estimadas, e a tela diz "estimada". Quando a fatura real chega, o cálculo na leitura se corrige sozinho.
- [Parcela mais antiga que a primeira fatura gravada cai nessa fatura, sem a marca de estimada] → É a regra do menor `closing_date` ao pé da letra. Na cópia de produção, nenhuma das 19 parcelas está nesse caso.
- [Compra cancelada ou estornada continua com parcelas previstas] → Fica fora do escopo. Os dados de hoje não têm nenhum caso para definir a regra. Se acontecer, entra numa change própria, com o caso real.
- [Duas compras com a mesma descrição, o mesmo número de parcelas e o mesmo dia ainda viram uma] → É bem mais raro que o D3 de hoje e é aceito. O Pluggy não manda um id da compra.
- [`purchaseDate` em UTC] → A conversão para o dia de São Paulo fica só no `PluggyClient` e na migration, testada com uma compra depois das 21:00. A conferência da tarefa 2.6 mostrou que 15 das 19 parcelas trazem a meia-noite UTC exata, que é só o dia: nelas vale o dia escrito. Convertê-las voltava um dia e separava parcelas da mesma compra (a de 23/06/2026 vem com hora só na parcela 3).
- [A mudança de `futureInstallments[].month` desloca a tela de Faturas em um mês] → É a correção pedida. O teste da tela e o do serviço mudam junto, e a decisão "Parcelas futuras calculadas na leitura" de `docs/03-arquitetura.md` é reescrita.
- [Regra de "paga" sem fatura gravada (vencimento passado) pode marcar como paga uma fatura não paga de um cartão sem faturas] → Só cartões sem nenhuma fatura gravada caem nisso. Hoje o GOLD tem faturas, e é o único cartão com parcelas.

## Migration Plan

1. A migration Drizzle acrescenta `transactions.purchase_date date null` e roda um `UPDATE` com o dia de `raw->'creditCardMetadata'->>'purchaseDate'` em São Paulo (ou o dia escrito, quando vier à meia-noite UTC), só onde o campo existir e for uma data válida. É idempotente e não muda nenhuma outra coluna.
2. A conferência acontece antes do deploy, na `valora_prod_copy` local: a coluna preenchida em todas as parcelas, as compras e a fatura de cada parcela. A compra de 17/12 não está na cópia de 19/12 e foi conferida com uma linha de teste num banco temporário: faturas de jan, fev e mar de 2027.
   - *Resultado (21/12/2026, só contagens):* 19 de 19 parcelas com `purchase_date`; 7 compras (1 em andamento e 6 quitadas), mais a de 17/12, que só está na produção; 11 faturas com parcelas, nenhuma com a soma das parcelas acima do total.
   - *A compra em andamento* já tem as 3 parcelas recebidas. Ela espera uma fatura que a regra de pagamento não dá como paga, porque a diferença foi quitada por um estorno no cartão, que a regra não conta. É a regra que já existia em `credit-card-bills`, fora do escopo desta change.
   - Nada roda no servidor de produção fora do `deploy.sh`.
3. O deploy é o normal (`infra/scripts/deploy.sh`), que faz backup antes. Para voltar, `deploy.sh <ref anterior>`: a coluna nula a mais não atrapalha a versão antiga.

## Open Questions

Nenhuma. As duas que estavam abertas foram decididas pelo usuário na revisão (21/12/2026):
- A lista "Em andamento" começa pela compra mais recente.
- O nome no menu é "Parcelamentos".
