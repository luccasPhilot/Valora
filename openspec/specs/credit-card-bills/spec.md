# credit-card-bills Specification

## Purpose
Faturas dos cartões de crédito: vencimento, próximas faturas e parcelas já comprometidas nos meses seguintes, e a tela de Faturas.
## Requirements
### Requirement: Gravação das faturas na sincronização
A sincronização MUST buscar as faturas de cada cartão e gravá-las em `credit_card_bills` pelo id do Pluggy, atualizando as já existentes. O `PluggyClient` MUST validar a resposta com Zod e converter os valores para centavos. Rodar a sincronização duas vezes MUST NOT duplicar faturas. A falha ao buscar as faturas de um cartão MUST NOT impedir que as contas e as transações do banco sejam gravadas.

#### Scenario: Fatura nova
- **WHEN** o Pluggy devolve uma fatura de R$ 1.234,56 com vencimento em 10/12/2026 e ela ainda não existe no banco
- **THEN** o Valora grava uma fatura com `total_cents` `123456` e `due_date` `2026-12-10`

#### Scenario: Sincronizar de novo
- **WHEN** a mesma fatura chega numa segunda sincronização, agora com R$ 500,00 pagos
- **THEN** continua existindo uma única fatura, com `paid_cents` `50000`

#### Scenario: Banco sem faturas
- **WHEN** o conector não devolve faturas ou a busca falha para um cartão
- **THEN** as contas e as transações daquele banco são gravadas normalmente e as estatísticas da execução registram a falha das faturas

### Requirement: Situação da fatura
A situação de uma fatura MUST ser `paid` quando o valor pago cobrir o total (ou o total for zero ou negativo), `overdue` quando não estiver paga e o vencimento já tiver passado, e `open` nos demais casos. A data de hoje MUST ser a de São Paulo.

#### Scenario: Fatura paga
- **WHEN** o total é `100000` e o valor pago é `100000`
- **THEN** a situação é `paid`

#### Scenario: Pagamento parcial
- **WHEN** o total é `100000`, o valor pago é `30000` e o vencimento é amanhã
- **THEN** a situação é `open`

#### Scenario: Vencida
- **WHEN** a fatura não está paga e venceu ontem
- **THEN** a situação é `overdue`

#### Scenario: Vence hoje
- **WHEN** a fatura não está paga e vence hoje
- **THEN** a situação é `open`

### Requirement: Fatura atual e próximas faturas
`GET /api/v1/credit-card-bills` MUST devolver uma entrada por cartão não oculto, com a fatura atual e até 3 próximas faturas. A fatura atual MUST ser, nesta ordem: a primeira fatura fechada não paga com vencimento de hoje em diante; a última fatura, se já venceu sem pagamento; e, sem nenhuma das duas, a fatura aberta montada a partir do saldo da conta. As próximas MUST ser as faturas fechadas seguintes à atual, em ordem de vencimento. A resposta MUST NOT expor o `raw`.

#### Scenario: Cartão com três faturas
- **WHEN** o cartão tem faturas vencendo em 10/11, 10/12 e 10/01 e hoje é 05/11/2026
- **THEN** a fatura atual é a de 10/11 e as próximas são as de 10/12 e 10/01

#### Scenario: Fatura de hoje já paga
- **WHEN** a fatura que vence hoje está paga e existe outra em 10/12
- **THEN** a fatura atual é a de 10/12

#### Scenario: Cartão oculto
- **WHEN** o cartão está marcado como "Ocultar dos totais"
- **THEN** ele não aparece na resposta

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

### Requirement: Cartões de bancos arquivados ficam de fora
`GET /api/v1/credit-card-bills` MUST NOT trazer cartões de bancos arquivados, e as faturas deles MUST NOT entrar na fatura em aberto nem na projeção do mês. As faturas gravadas MUST continuar no banco.

#### Scenario: Banco arquivado
- **WHEN** o banco do cartão "Visa" está arquivado
- **THEN** o cartão não aparece na resposta e a fatura dele não entra na projeção do fim do mês

#### Scenario: Reativado
- **WHEN** o banco é reativado
- **THEN** o cartão volta à resposta com as faturas que já estavam gravadas

### Requirement: Valor pago a partir do extrato do cartão
O valor pago de uma fatura, usado na situação e na resposta de `GET /api/v1/credit-card-bills`, MUST ser o maior entre o informado pelo Pluggy (`credit_card_bills.paid_cents`), a soma dos pagamentos do extrato do próprio cartão no ciclo da fatura e o débito reconhecido na conta do mesmo banco. O estorno MUST NOT ser somado ao valor pago, exceto quando quita a fatura (veja "Fatura quitada com estorno"). Pagamento do extrato é uma transação do cartão com valor positivo na categoria padrão "Pagamento de fatura" ou "Transferência entre contas", pendente ou lançada, vinda do Open Finance ou manual. O ciclo MUST começar no dia seguinte ao fechamento da fatura e terminar, inclusive, no próximo fechamento posterior entre as faturas do mesmo cartão; sem fechamento posterior, o ciclo não tem fim. Fatura sem data de fechamento MUST usar só o valor informado pelo Pluggy. O cálculo MUST ser feito na leitura, sem alterar `paid_cents`.

#### Scenario: Conector que não informa o pagamento
- **WHEN** a fatura de `100000` fechou em 03/10/2026, vence em 10/10/2026, `paid_cents` é `0` e o extrato do cartão tem um pagamento pendente de `100000` em 10/10/2026
- **THEN** a fatura tem `paidCents` `100000` e situação `paid`, e `paid_cents` continua `0` no banco

#### Scenario: Pagamento informado e no extrato
- **WHEN** `paid_cents` é `100000` e o extrato do cartão tem o mesmo pagamento de `100000` no ciclo
- **THEN** a fatura tem `paidCents` `100000`, sem somar os dois

#### Scenario: Pago em duas partes
- **WHEN** a fatura é de `100000` e o ciclo tem pagamentos de `60000` e `40000`
- **THEN** a situação é `paid`

#### Scenario: Pagamento parcial no extrato
- **WHEN** a fatura é de `100000`, venceu ontem, `paid_cents` é `0` e o ciclo tem um pagamento de `30000`
- **THEN** a fatura tem `paidCents` `30000` e situação `overdue`

#### Scenario: Pagamento até o dia do fechamento
- **WHEN** a fatura fechou em 03/10/2026 e o único pagamento do cartão é de 03/10/2026 ou de antes
- **THEN** ele não conta para essa fatura

#### Scenario: Pagamento do ciclo seguinte
- **WHEN** o cartão tem faturas fechadas em 03/10/2026 e 03/11/2026 e há um pagamento em 10/11/2026
- **THEN** o pagamento conta só para a fatura fechada em 03/11/2026

#### Scenario: Fatura sem fechamento
- **WHEN** a fatura não tem data de fechamento, `paid_cents` é `0` e há um pagamento no extrato
- **THEN** a fatura tem `paidCents` `0`

#### Scenario: Entrada que não é pagamento
- **WHEN** a fatura não tem pagamento, e o ciclo tem um estorno no cartão em outra categoria e um pagamento no extrato de outro cartão
- **THEN** nenhum deles conta para a fatura

#### Scenario: Pagamento lançado à mão
- **WHEN** o ciclo tem uma transação manual no cartão, positiva, na categoria "Pagamento de fatura"
- **THEN** ela conta no valor pago

#### Scenario: Fatura em aberto volta a aparecer
- **WHEN** hoje é 20/10/2026, a última fatura gravada venceu em 10/10/2026, foi paga só pelo extrato do cartão e o cartão tem saldo de `250000`
- **THEN** a fatura atual vale `250000`, com vencimento estimado em 10/11/2026 e situação `open`

#### Scenario: Projeção do mês
- **WHEN** a única fatura vencida do cartão foi paga só pelo extrato do cartão
- **THEN** ela não entra em `GET /api/v1/projection` como fatura atrasada

#### Scenario: Pagamento classificado como transferência
- **WHEN** a fatura de `100000` fechou em 03/10/2026 e o extrato do cartão tem uma entrada de `100000` em 10/10/2026 na categoria "Transferência entre contas"
- **THEN** a fatura tem `paidCents` `100000` e situação `paid`

### Requirement: Data do pagamento informado pelo Pluggy
Ao calcular `paid_cents`, a sincronização MUST ignorar os pagamentos da fatura com data igual ou anterior ao fechamento dela, que pertencem à fatura anterior. Pagamento sem data, ou de fatura sem fechamento, MUST contar. O `raw` MUST continuar guardando a resposta inteira.

#### Scenario: Pagamento da fatura anterior
- **WHEN** a fatura de `150000` fechou em 03/11/2026 e o Pluggy informa nela um pagamento de `100000` de 10/10/2026
- **THEN** `paid_cents` é `0`

#### Scenario: Pagamento da própria fatura
- **WHEN** a fatura de `150000` fechou em 03/11/2026 e o Pluggy informa nela um pagamento de `150000` de 10/11/2026
- **THEN** `paid_cents` é `150000`

#### Scenario: Pagamento sem data
- **WHEN** o Pluggy informa um pagamento de `150000` sem data
- **THEN** `paid_cents` é `150000`

### Requirement: Pagamento reconhecido na conta do mesmo banco
Uma saída na categoria padrão "Pagamento de fatura", em conta da mesma conexão do cartão, com valor exatamente igual ao total da fatura e data no ciclo dela, MUST quitar a fatura. Se a mesma saída servir para faturas de mais de um cartão, inclusive um cartão oculto, ela MUST NOT contar para nenhuma.

#### Scenario: Cartão ainda não mostra o pagamento
- **WHEN** a fatura de `100000` fechou em 03/10/2026, não há pagamento no cartão e a conta corrente do mesmo banco tem uma saída de `100000` em 10/10/2026 em "Pagamento de fatura"
- **THEN** a fatura tem `paidCents` `100000` e situação `paid`

#### Scenario: Valor diferente
- **WHEN** a saída na conta corrente é de `99999` e a fatura é de `100000`
- **THEN** a saída não conta para a fatura

#### Scenario: Outro banco
- **WHEN** a saída de `100000` está na conta de outro banco
- **THEN** a saída não conta para a fatura

#### Scenario: Dois cartões com o mesmo total
- **WHEN** dois cartões do mesmo banco têm faturas de `100000` no mesmo ciclo e há uma única saída de `100000`
- **THEN** a saída não conta para nenhuma das duas

#### Scenario: Cartão oculto com o mesmo total
- **WHEN** um cartão visível e um oculto do mesmo banco têm faturas de `100000` no mesmo ciclo e há uma única saída de `100000`
- **THEN** a fatura do cartão visível continua sem esse pagamento

### Requirement: Fatura quitada com estorno
Uma fatura com valor pago menor que o total MUST contar como paga, com `paidCents` igual ao total, quando o valor pago mais os estornos do ciclo somar exatamente o total. Estorno é uma transação do próprio cartão com valor positivo numa categoria de despesa, pendente ou lançada, vinda do Open Finance ou manual. Só MUST contar o estorno com data do dia seguinte ao fechamento até o último pagamento do extrato do cartão no ciclo, inclusive. Sem pagamento no extrato do cartão no ciclo, ou com soma diferente do total, o estorno MUST NOT mudar o valor pago nem a situação. O cálculo MUST ser feito na leitura, sem alterar `paid_cents`.

#### Scenario: Estorno completa o pagamento
- **WHEN** a fatura de `150893` fechou em 11/08/2026, o cartão tem um estorno de `5548` em 13/08/2026 e um pagamento de `145345` em 18/08/2026
- **THEN** a fatura tem `paidCents` `150893` e situação `paid`

#### Scenario: Dois estornos completam o pagamento
- **WHEN** a fatura é de `100000` e o ciclo tem estornos de `3000` e `2000` e, depois deles, um pagamento de `95000`
- **THEN** a situação é `paid`

#### Scenario: Diferença que não fecha
- **WHEN** a fatura de `100000` venceu ontem e o ciclo tem um estorno de `3000` e, depois dele, um pagamento de `95000`
- **THEN** a fatura tem `paidCents` `95000` e situação `overdue`

#### Scenario: Estorno maior que a diferença
- **WHEN** a fatura de `100000` venceu ontem e o ciclo tem um estorno de `8000` e, depois dele, um pagamento de `95000`
- **THEN** a fatura tem `paidCents` `95000` e situação `overdue`

#### Scenario: Total pago inteiro apesar do estorno
- **WHEN** a fatura é de `100000` e o ciclo tem um estorno de `5000` e um pagamento de `100000`
- **THEN** a fatura tem `paidCents` `100000`, sem somar o estorno

#### Scenario: Estorno sem pagamento
- **WHEN** a fatura é de `5000`, ainda não venceu, e o ciclo tem só um estorno de `5000`
- **THEN** a fatura tem `paidCents` `0` e situação `open`

#### Scenario: Estorno até o dia do fechamento
- **WHEN** a fatura de `100000` fechou em 11/08/2026, há um estorno de `5000` em 11/08/2026 e um pagamento de `95000` em 18/08/2026
- **THEN** o estorno não conta, e a fatura tem `paidCents` `95000`

#### Scenario: Outro estorno depois do pagamento
- **WHEN** uma fatura foi quitada por um estorno e um pagamento, e chega outro estorno no mesmo ciclo, com data posterior ao pagamento
- **THEN** a fatura continua `paid`

#### Scenario: Entrada fora das categorias de despesa
- **WHEN** a entrada que fecharia a diferença está sem categoria ou numa categoria de receita
- **THEN** ela não conta para a fatura

#### Scenario: Compra parcelada quitada
- **WHEN** a única fatura não paga de uma compra parcelada passa a paga por um estorno
- **THEN** a compra aparece como `finished` em `GET /api/v1/installment-purchases`

