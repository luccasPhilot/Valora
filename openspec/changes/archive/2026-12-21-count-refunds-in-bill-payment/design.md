## Context

`CreditCardBillsService.findBillsByCard` calcula na leitura o valor pago de cada fatura: o maior entre `paid_cents`, os pagamentos do extrato do cartão no ciclo (`applyCardPayments`) e o débito exato na conta do mesmo banco (`findBillsPaidByDebit`). O ciclo vai do dia seguinte ao fechamento até o próximo fechamento, inclusive. O estorno não entra em nenhuma das três fontes.

O que os dados mostram (cópia local `valora_prod_copy` de 19/12/2026, só leitura; 29 faturas de 3 cartões):

| Caso | Faturas | Observação |
|---|---|---|
| Estorno no ciclo de pagamento | 4 | todas têm pagamento no extrato |
| Dessas, total pago inteiro apesar do estorno | 3 | já contam como pagas |
| Dessas, pagamento menor que o total | 1 | agosto/2026: faltam 5548, e o único estorno é de 5548 |

Nas três primeiras, o usuário pagou o total cheio e o estorno abateu a fatura seguinte. Ou seja, um estorno no ciclo **não** quer dizer que a fatura atual custou menos: isso depende de quanto foi pago.

## Goals / Non-Goals

**Goals:**
- A fatura cujo pagamento foi completado por estornos conta como paga em Faturas, Parcelamentos e na projeção.
- Nunca marcar como paga uma fatura que ainda pode ter algo a pagar.

**Non-Goals:**
- Conciliar o total da fatura com as transações dela.
- Tratar o cancelamento de compra parcelada.
- Mudar a regra do débito na conta.

## Decisions

### 1. O estorno só completa a diferença exata, e só com pagamento

Uma fatura não paga passa a paga quando: há pelo menos um pagamento no extrato do cartão no ciclo dela, e o valor pago mais os estornos considerados é **igual** ao total. O valor pago é o de hoje, o maior entre o informado e o extrato.

O erro perigoso é marcar como paga uma fatura em aberto, porque ela sumiria da projeção e o usuário poderia esquecer de pagá-la. O erro contrário só repete o que acontece hoje.

- *Alternativa: somar sempre os estornos ao valor pago.* Recusada: o valor pago passaria do total nas três faturas pagas inteiras, e a tela diria "já pagos" para dinheiro que o usuário não pagou.
- *Alternativa: aceitar quando pago mais estornos passar do total.* Recusada: um estorno grande cobriria um pagamento parcial, sem sinal de que o banco abateu esta fatura e não a seguinte.

### 2. Só os estornos até o último pagamento do ciclo

Contam os estornos do dia seguinte ao fechamento até a data do último pagamento do extrato no ciclo, inclusive. É o que o banco já tinha abatido quando o usuário pagou. Sem esse limite, um segundo estorno no mesmo ciclo, depois do pagamento, quebraria a igualdade, e uma fatura já paga voltaria a "Vencida".

### 3. O que é estorno

Transação do cartão com valor positivo numa categoria `kind = 'expense'`, a definição de `docs/01-produto.md` ("Receita, despesa e estorno"). Pendente ou lançada, do Open Finance ou manual, como os pagamentos. As duas categorias de pagamento são `transfer`, então nenhuma entrada conta duas vezes. Uma entrada sem categoria fica de fora: pode ser um pagamento não reconhecido, e trocar a categoria resolve.

### 4. Onde fica

- `bill-payments.ts`: função pura `settleWithRefunds(bills, payments, refunds)`, de um cartão só, usando o `isInCycle` que já existe. Roda depois de `applyCardPayments`. A fatura quitada sai com `paidCents` igual a `totalCents`, como na regra do débito, e `billStatus` não muda.
- `credit-card-bills.repository.ts`: `findRefunds(accountIds, afterDate)`, no formato de `findPayments`.
- `credit-card-bills.service.ts`: `findBillsByCard` lê os estornos junto com os pagamentos e os débitos (`Promise.all`, uma consulta a mais, sem N+1).

Projeção e Parcelamentos já usam esse serviço e não mudam.

## Risks / Trade-offs

- [Pagamento parcial e um estorno que por acaso soma a diferença exata, mas foi abatido da fatura seguinte] → Aceito: exige coincidência de centavos entre três valores.
- [Banco que só informa o pagamento na fatura, sem lançá-lo no extrato do cartão] → Sem a data do pagamento, a regra não vale, e a fatura fica como hoje.
- [Estorno classificado pelo banco numa categoria de receita ou transferência] → Não conta até o usuário trocar a categoria. O cálculo na leitura se corrige na hora.
- [Estorno lançado à mão e também recebido do banco] → A soma dobra, a igualdade falha e a fatura continua em aberto. A duplicata já é sugerida em Transações.
- [Pagamento extra no mesmo ciclo, menor que o estorno, numa fatura já quitada por ele] → A soma passa do total, a igualdade falha e a fatura volta a ficar em aberto. Exemplo: total de 100000, estorno de 5000, pagamento de 95000 e depois mais 2000 adiantados. Aceito: é raro e erra para o lado seguro. Se o extra chegar ao valor do estorno, os pagamentos sozinhos já cobrem o total.

## Migration Plan

Sem migration. O deploy é o normal (`infra/scripts/deploy.sh`), e voltar a versão desfaz a regra sem deixar resto. Antes, a conferência na `valora_prod_copy` (só leitura) compara as faturas pagas antes e depois: só a de agosto do GOLD deve mudar.

**Conferido em 21/12/2026**, num clone temporário da cópia, já apagado, com a data de 19/12/2026: das 29 faturas, só a de 11/08/2026 mudou (pago 145345 → 150893, `overdue` → `paid`). Compras em andamento: 1 → 0. Quitadas: 6 → 7.
