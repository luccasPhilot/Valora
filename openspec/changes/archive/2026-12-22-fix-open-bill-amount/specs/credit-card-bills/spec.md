## MODIFIED Requirements

### Requirement: Fatura aberta a partir do saldo da conta
O Pluggy só devolve faturas fechadas, e o `balance_cents` de um cartão é o limite usado dele: tudo o que se deve, inclusive as parcelas que ainda vão cair. Quando o cartão não tiver fatura fechada pendente (ou não tiver faturas gravadas), a fatura atual MUST ser a fatura aberta, que vale o `balance_cents` da conta menos:
- as parcelas, recebidas ou previstas, das faturas seguintes à aberta, inclusive as que passam do período da lista de parcelas futuras;
- a última fatura fechada, enquanto ela contar como paga só pelo débito na conta do banco e o extrato do cartão ainda não mostrar o pagamento, porque até lá o banco não liberou esse limite.

Um desconto que deixe o valor negativo MUST NOT ser feito: nesse caso, o saldo não o inclui. Com faturas gravadas, o vencimento MUST ser estimado em um mês depois do vencimento da última fatura; sem faturas, MUST vir do vencimento informado nos dados do cartão, com `dueDate` nulo se o banco não informar. A resposta MUST NOT inventar próximas faturas.

#### Scenario: Todas as faturas fechadas estão pagas
- **WHEN** o cartão tem saldo de `250000`, a última fatura vence em 10/10/2026 e está paga, e hoje é 06/11/2026
- **THEN** a fatura atual vale `250000` com vencimento estimado em 10/11/2026, `isEstimatedDueDate` verdadeiro, e a lista de próximas fica vazia

#### Scenario: Compra parcelada em andamento
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, a fatura de dezembro de 2026 está paga, o saldo é `39204`, a única compra é a de 3 × `13068` de 17/12/2026 e hoje é 22/12/2026
- **THEN** a fatura atual vale `13068`, com vencimento estimado em 18/01/2027

#### Scenario: Parcela do mês ainda não lançada
- **WHEN** a fatura de janeiro de 2027 dessa compra está paga, o saldo é `26136`, o banco ainda não mandou a parcela 2, de 17/01, e hoje é 19/01/2027
- **THEN** a fatura atual vale `13068`, com vencimento estimado em 18/02/2027

#### Scenario: Compra em mais de 12 vezes
- **WHEN** a parcela 1 de uma compra de 24 × `10000` está na fatura aberta e o saldo é `240000`
- **THEN** a fatura atual vale `10000`

#### Scenario: Fatura paga na conta e limite ainda não liberado
- **WHEN** a fatura de dezembro, de `11385`, conta como paga pelo débito de 18/12 na conta, o extrato do cartão ainda não mostra o pagamento, o saldo é `50589` e a compra de 3 × `13068` já chegou
- **THEN** a fatura atual vale `13068`

#### Scenario: Pagamento já no extrato do cartão
- **WHEN** o pagamento da fatura de dezembro também está no extrato do cartão e o saldo é `39204`, com a mesma compra
- **THEN** a fatura atual vale `13068`, sem descontar a fatura de dezembro

#### Scenario: Saldo menor que as parcelas
- **WHEN** o saldo é `10000` e as parcelas das faturas seguintes somam `26136`
- **THEN** a fatura atual vale `10000`

#### Scenario: Última fatura vencida sem pagamento
- **WHEN** a última fatura venceu em 10/10/2026 sem nenhum pagamento e hoje é 06/11/2026
- **THEN** a fatura atual é essa fatura, com situação `overdue`

#### Scenario: Pagamento parcial antigo
- **WHEN** uma fatura de agosto tem pagamento parcial, a última fatura está paga e o cartão tem saldo
- **THEN** a fatura de agosto não vira a atual e a atual vem do saldo da conta

#### Scenario: Conector sem faturas e com vencimento
- **WHEN** o cartão tem saldo de `250000` e os dados da conta informam vencimento em 15/11/2026
- **THEN** a fatura atual vale `250000` com vencimento em 15/11/2026 e a lista de próximas fica vazia

#### Scenario: Vencimento desatualizado
- **WHEN** o cartão tem saldo de `250000`, os dados da conta informam vencimento em 10/10/2026 e hoje é 06/11/2026
- **THEN** a fatura atual vale `250000` com vencimento estimado em 10/11/2026 e `isEstimatedDueDate` verdadeiro

#### Scenario: Conector sem vencimento
- **WHEN** o cartão tem saldo de `250000` e nenhum vencimento é informado
- **THEN** a fatura atual vale `250000` com `dueDate` nulo

#### Scenario: Fatura zerada
- **WHEN** o saldo do cartão é zero e não há vencimento válido
- **THEN** a fatura atual vale `0` e a tela não mostra aviso de vencimento

### Requirement: Parcelas futuras
A resposta MUST trazer, por cartão, as parcelas futuras somadas pelo mês de vencimento da fatura, do mês atual até 11 meses à frente. As compras, as parcelas previstas e a fatura de cada parcela MUST seguir as regras de `installment-purchases`: compras separadas pela data da compra, parcelas restantes previstas a partir da parcela recebida de maior número, uma por mês, no mesmo dia do mês (ou no último dia, em meses mais curtos), e cada parcela na fatura do ciclo em que cai. As parcelas futuras MUST ser as das faturas seguintes à última que a resposta lista (a atual ou a mais distante das próximas), recebidas ou previstas, para nenhuma aparecer duas vezes nem ficar de fora. A resposta MUST trazer também `currentBillInstallments`, com o mês e a soma das parcelas que estão na fatura atual, ou nulo quando não houver nenhuma. Compras com `installment_total` nulo ou 1 MUST NOT gerar parcelas futuras. Cada mês MUST dizer se alguma parcela dele tem fatura estimada.

#### Scenario: Compra em 3 vezes na parcela 1
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, a fatura atual é a de dezembro de 2026, e a parcela 1 de 3 de "LOJA X", de R$ 100,00, é de 15/11/2026
- **THEN** as parcelas futuras são `10000` na fatura de janeiro de 2027 e `10000` na de fevereiro de 2027, e `currentBillInstallments` traz `10000` em dezembro de 2026

#### Scenario: Compra depois do fechamento
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, a fatura atual é a de janeiro de 2027, e a parcela 1 de 3, de R$ 130,68, é de 17/12/2026
- **THEN** as parcelas futuras são `13068` em fevereiro de 2027 e `13068` em março de 2027, e `currentBillInstallments` traz `13068` em janeiro de 2027

#### Scenario: Fatura fechada ainda pendente
- **WHEN** a fatura atual é a de dezembro de 2026, fechada em 11/12 e não paga, e a parcela 1 de 3, de R$ 130,68, é de 17/12/2026
- **THEN** as parcelas futuras são `13068` em janeiro, fevereiro e março de 2027, e `currentBillInstallments` é nulo

#### Scenario: Última parcela
- **WHEN** a parcela mais recente é 3 de 3 e está na fatura atual
- **THEN** a compra não gera parcelas futuras, e o valor dela entra em `currentBillInstallments`

#### Scenario: Dia 31 em mês curto
- **WHEN** a parcela 1 de 3 foi em 31/01/2027
- **THEN** a parcela 2 é prevista em 28/02/2027

#### Scenario: Compra à vista
- **WHEN** a transação não tem parcelas
- **THEN** ela não entra nas parcelas futuras

#### Scenario: Parcelas com centavos diferentes
- **WHEN** a parcela 1 de 3 foi de R$ 60,00 e a parcela 2 de R$ 59,98, com a mesma data de compra
- **THEN** as duas pertencem à mesma compra e a parcela 3 é prevista com `5998`

#### Scenario: Duas compras iguais em dias diferentes
- **WHEN** o cartão tem a parcela 1 de 3 de "LOJA X", de R$ 50,00, com data de compra 02/11/2026, e outra igual com data de compra 20/11/2026
- **THEN** as duas geram parcelas futuras, e não uma só

### Requirement: Tela de faturas do cartão
A tela `/contas/:accountId/faturas` MUST mostrar a fatura atual (valor, vencimento, situação com ícone e texto), as próximas faturas e as parcelas futuras pelo mês da fatura ("Fatura de fev. 2027"). Mês com fatura estimada MUST dizer "estimada". As parcelas futuras MUST ser uma lista simples de mês e valor, sem barra. Quando houver parcelas na fatura atual, a seção MUST dizer o valor e o mês, como "R$ 130,68 em parcelas de jan. 2027 já estão na fatura atual.". A seção de parcelas futuras MUST ter o link "Ver parcelamentos", que abre `/parcelamentos?cartao=<accountId>`. O painel do cartão na tela de Contas MUST ter a ação "Ver faturas". A tela MUST ter os estados carregando, vazio e erro, funcionar de 320 px até 1440 px e respeitar "Ocultar valores".

#### Scenario: Fatura vencida
- **WHEN** a fatura atual está vencida e não paga
- **THEN** a tela mostra a situação "Vencida" com ícone e texto, sem depender só da cor

#### Scenario: Parcela do mês na fatura atual
- **WHEN** a fatura atual, de janeiro de 2027, tem R$ 130,68 em parcelas, e há R$ 130,68 em fevereiro e R$ 130,68 em março
- **THEN** a seção mostra "R$ 130,68 em parcelas de jan. 2027 já estão na fatura atual." e as linhas de fevereiro e março, sem barra

#### Scenario: Última parcela na fatura atual
- **WHEN** há parcelas na fatura atual e nenhuma depois dela
- **THEN** a seção mostra o valor que já está na fatura atual e "Nenhuma parcela depois dela.", e não o estado vazio

#### Scenario: Sem parcelas futuras
- **WHEN** o cartão não tem compras parceladas em andamento
- **THEN** a seção de parcelas mostra o estado vazio, não uma lista zerada

#### Scenario: Ver parcelamentos do cartão
- **WHEN** o usuário toca em "Ver parcelamentos" na tela de faturas do GOLD
- **THEN** a tela Parcelamentos abre filtrada pelo GOLD

#### Scenario: Erro de carregamento
- **WHEN** a API falha ou devolve uma resposta fora do formato
- **THEN** a tela mostra o estado de erro com a ação "Tentar de novo"
