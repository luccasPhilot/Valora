## Why

A tela Faturas usa como "Fatura atual" o saldo que o banco informa para o cartão, e esse saldo é o **limite usado**, não a fatura: ele inclui as parcelas que ainda vão cair. Em 22/12/2026, o GOLD mostrava R$ 392,04, a compra inteira em 3x, quando a fatura de janeiro tem R$ 130,68. Fevereiro e março apareciam de novo em "Parcelas futuras".

O mesmo número deixa "Faturas em aberto", em Contas, R$ 261,36 acima do certo. A partir de 01/01/2027 ele também entra na projeção do mês, até o banco fechar a fatura, por volta de 11/01. A correção precisa chegar antes disso.

## What Changes

- **Fatura aberta com o valor certo.** Enquanto o banco não fecha a fatura, ela vale o limite usado menos as parcelas das faturas seguintes. A regra vale para todos os cartões.
- **Fatura paga não é somada à atual.** Depois do débito na conta, o banco leva um ou dois dias para liberar o limite. Nesse intervalo, a fatura já paga também é descontada. Nos dados do GOLD, isso acontece em 19/11 e em 19/12.
- **Parcelas futuras sem repetir nem pular mês.** A lista passa a trazer as parcelas das faturas depois da atual, já cobradas ou não, e diz quanto da fatura atual é parcela: "R$ 130,68 em parcelas de jan. 2027 já estão na fatura atual."
- **Contas mostra a mesma fatura.** O valor de cada cartão e o total "Faturas em aberto" passam a usar a fatura atual da tela Faturas.
- **Patrimônio continua descontando a dívida inteira, com o nome certo.** Os valores não mudam. "Faturas em aberto" vira **"Dívida nos cartões"** no cartão e no relatório de patrimônio, para o mesmo nome não ter dois valores no app, e a nota passa a dizer que as parcelas futuras estão incluídas.
- **Sem barras por mês.** "Parcelas futuras", em Faturas, e "Comprometido por mês", em Parcelamentos, viram uma lista simples de mês e valor. Com parcelas iguais, as barras ficam todas cheias e não dizem nada.

Itens cobertos (já marcados como feitos, nenhum item novo):
- `docs/07-roadmap.md`, Fase 2: **Faturas do cartão** e **Parcelamentos**.
- `docs/07-roadmap.md`, Fase 3: **Evolução do patrimônio** (só o nome e a nota).

**A change contraria três documentos**, que tratam o saldo do cartão como a fatura em aberto: `docs/04-modelo-de-dados.md` ("Saldo do cartão" e `accounts.balance_cents`), `docs/03-arquitetura.md` (`GET /accounts`) e `docs/01-produto.md` ("Patrimônio", o que entra e o que não entra). A [documentação do Pluggy](https://docs.pluggy.ai/docs/accounts) diz que, no Open Finance, esse saldo é o limite usado, e os quatro cartões conectados confirmam. A change corrige os três.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `credit-card-bills`: valor da fatura aberta, quais parcelas são futuras e a tela de faturas.
- `accounts-view`: a fatura atual de cada cartão e o total das faturas em aberto.
- `installment-purchases`: "Comprometido por mês" sem barras.
- `net-worth`: `openBillsCents` descrito como a dívida inteira nos cartões, e o nome da linha no cartão de patrimônio.
- `reports`: o mesmo nome no relatório de patrimônio.

`month-projection` usa a fatura atual e se corrige sozinha, sem mudar os requisitos dela.

## Impact

- **Backend:** `credit-card-bills` (regra da fatura aberta e das parcelas futuras), `installment-purchases/bill-cycle.ts` (mês da fatura aberta), `accounts` (fatura atual por cartão) e `net-worth` (de onde vem a dívida).
- **API:** campos novos, nenhum removido. `GET /accounts` e `PATCH /accounts/:id` ganham `currentBillCents`; `GET /credit-card-bills` ganha `currentBillInstallments`. Mudam de valor `currentBill` e `futureInstallments`, `totals.openCreditCardBillsCents` e a projeção do mês.
- **Frontend:** telas Faturas, Parcelamentos, Contas, Investimentos (cartão de patrimônio) e o relatório de patrimônio.
- **Banco e sincronização:** nada muda. Sem migration, e as fotos diárias continuam como estão.
- **Docs:** `01-produto.md`, `02-open-finance.md`, `03-arquitetura.md`, `04-modelo-de-dados.md`, `06-design-system.md` e `07-roadmap.md`.

## Fora do escopo

- **Mostrar a fatura aberta junto com uma fechada pendente:** a tela continua com uma fatura atual por vez.
- **Compra parcelada cancelada:** as parcelas previstas dela continuam contando, como hoje em Parcelamentos.
- **Saldo que o banco demora a atualizar:** o Valora mostra o último valor recebido.
- **Patrimônio nos dias entre o pagamento e a liberação do limite:** continua como hoje.
- Itens da seção "Fora do escopo" de `docs/01-produto.md`: nenhum é tocado. O Valora continua só lendo.
