## Why

Uma compra parcelada chega do Open Finance como transações soltas, uma por parcela, e o Valora só mostra o selo "1/3" e, na tela de Faturas, a soma das parcelas futuras por mês. Não dá para ver a compra como um todo: quanto custou, quanto já foi pago, quanto falta, quando termina e quanto do limite ela ocupa. Exemplo real: a compra "MC SURPREENDA" de 17/12/2026, no cartão GOLD final 1967, é de 3 × R$ 130,68 = R$ 392,04, exatamente o limite que o banco informa como usado.

A conferência com os dados de produção (só leitura) achou também um erro na projeção atual. Ela conta o mês pela data da parcela, mas a parcela cai na fatura do ciclo em que foi lançada. Uma compra de 17/12, depois do fechamento do dia 11, cai na fatura que vence em 18/01. As parcelas seguintes caem nas faturas de fevereiro e março, e a tela de hoje mostra janeiro e fevereiro.

## What Changes

- **Compra parcelada como objeto.** As parcelas de uma compra são juntadas na leitura, pela data da compra que o Pluggy manda (`creditCardMetadata.purchaseDate`) mais o cartão, a descrição normalizada e o total de parcelas. Isso resolve o D3 de `docs/08-revisao-e-proximas-fases.md`: duas compras iguais em dias diferentes deixam de virar uma.
- **Coluna nova `transactions.purchase_date`**, gravada pela sincronização a partir do `raw` e preenchida para o histórico já gravado.
- **Cada parcela na fatura certa.** A parcela pertence à fatura do ciclo em que foi lançada: a primeira fatura do cartão com fechamento no dia da parcela ou depois, a mesma regra de ciclo do valor pago. Para os meses seguintes, o fechamento é estimado pelo dia do último fechamento conhecido. O `billForecastDate` do Pluggy não é usado: nas 20 parcelas reais ele aponta outro mês em 10 e não vem em 1.
- **Parcela paga** é a que está numa fatura paga, pela regra que já existe em `credit-card-bills`. Sem a fatura gravada, conta como paga quando o vencimento estimado já passou.
- **API nova** `installment-purchases`: lista paginada de compras em andamento e quitadas, com filtro por cartão; detalhe de uma compra com todas as parcelas; e resumo do compromisso futuro (por mês de vencimento da fatura, o total que falta e o limite ocupado por cartão).
- **Tela nova "Parcelamentos"** (`/parcelamentos`), no grupo "Planejamento" do menu: resumo do compromisso, barras por mês, limite ocupado por cartão, filtro por cartão e a lista de compras, com o progresso de cada uma.
- **Detalhe da compra**, num painel como o detalhe da transação: total, "3x de R$ 130,68", data da compra, parcelas pagas com barra de progresso, pago e falta, a lista de parcelas com a fatura e a situação de cada uma, a categoria e o cartão. Abre pela lista de Parcelamentos e pela linha "Parcela" do detalhe de qualquer transação parcelada.
- **Parcelas futuras na tela de Faturas** passam a usar o mês de vencimento da fatura, com o link "Ver parcelamentos" filtrado para o cartão.
- **BREAKING (contrato interno):** o significado de `futureInstallments[].month` em `GET /api/v1/credit-card-bills` muda de "mês da data da parcela" para "mês de vencimento da fatura". Só o front do Valora lê esse campo, e ele muda na mesma change.

As telas de outro app que o usuário mandou serviram só de referência para o conteúdo. O visual segue o Design System do Valora (sem card dentro de card, barras numa cor só, situação com ícone e texto). As datas daquele app não foram usadas, porque ele mostra a mesma 1ª parcela em meses diferentes em cada tela.

Itens cobertos:
- `docs/07-roadmap.md`, Fase 2: **Faturas do cartão** (já marcado como feito). A change corrige as "parcelas futuras" desse item.
- `docs/08-revisao-e-proximas-fases.md`, Fase 5: **Parcelas como compromisso**, só a parte do limite ocupado e do compromisso por mês. "Quanto da renda de cada mês já está comprometido" fica de fora (veja abaixo).
- `docs/08-revisao-e-proximas-fases.md`, dívida **D3**: chave da compra com a data da compra.

O roadmap não tem um item "Parcelamentos". A última tarefa acrescenta um à Fase 2 e o marca como feito.

## Capabilities

### New Capabilities

- `installment-purchases`: juntar as parcelas em compras, ligar cada parcela à fatura do ciclo, saber se ela está paga, API de compras e de compromisso, tela Parcelamentos e detalhe da compra.

### Modified Capabilities

- `credit-card-bills`: a projeção de "Parcelas futuras" passa a agrupar pelo mês de vencimento da fatura e a separar compras pela data da compra; a tela de faturas ganha o link para Parcelamentos.
- `transactions-view`: cada transação parcelada passa a trazer `installmentPurchaseId`, e a linha "Parcela" do detalhe abre a compra.
- `database-schema`: coluna `transactions.purchase_date`.
- `open-finance-sync`: a sincronização grava `purchase_date`.

## Impact

- **Banco:** migration com a coluna `transactions.purchase_date` (`date`, nula) e o preenchimento a partir do `raw` já gravado. Nenhuma tabela nova.
- **Backend:** módulo novo `backend/src/modules/installment-purchases/`, com funções puras para agrupar, ligar à fatura e calcular a situação. `credit-card-bills` passa a usar a mesma regra de parcelas. Mudam também o `PluggyClient` (que lê `purchaseDate`), a gravação da sincronização e o mapeamento de transações (`installmentPurchaseId`).
- **API:** `GET /api/v1/installment-purchases`, `GET /api/v1/installment-purchases/summary`, `GET /api/v1/installment-purchases/:id`, um campo novo em `GET /api/v1/transactions` e `/transactions/:id`, e o significado de `futureInstallments[].month`.
- **Frontend:** feature nova `frontend/src/features/installment-purchases/`, rota `/parcelamentos`, item no menu, schemas em `frontend/src/lib/api/`, e mudanças em `credit-card-bills/future-installments.tsx` e `transactions/transaction-detail.tsx`.
- **Docs:** `01-produto.md`, `03-arquitetura.md` (Decisões), `04-modelo-de-dados.md`, `06-design-system.md` (menu e componentes), `07-roadmap.md` e `08-revisao-e-proximas-fases.md` (D3 e Fase 5).
- **Produção:** nada muda até o deploy normal pelo `deploy.sh`. A migration só acrescenta uma coluna nula e a preenche a partir do `raw`.

## Fora do escopo

- **Renda comprometida por mês** (parte do item "Parcelas como compromisso" da Fase 5): depende de definir "renda do mês" com previsões e fica para o fluxo de caixa de 30, 60 e 90 dias.
- **Compras novas ainda não lançadas, simulação "e se eu parcelar" e "melhor dia de compra":** itens próprios da Fase 5.
- **Compra cancelada ou estornada:** o estorno não desconta parcelas futuras nesta change (veja os riscos no design).
- **Juros, IOF e parcelamento da fatura:** o Valora só conhece as parcelas que o banco manda.
- **Editar ou criar parcelamento à mão:** lançamento manual continua só como complemento, sem parcelas.
- **Alertas ou push sobre parcelas.**
- Itens da seção "Fora do escopo" de `docs/01-produto.md` (IA conversacional, carteira com saldo, multiusuário, chat, movimentar dinheiro, uso comercial): nenhum é tocado. A tela é só leitura.
