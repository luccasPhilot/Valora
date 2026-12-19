## Context

`applyCardPayments` usa o maior valor entre `paid_cents` (soma de `payments[].amount`) e as entradas do cartão em `credit_card_payment`, no ciclo da fatura. O vencimento de dezembro mostrou três casos que escapam: entrada em `account_transfer`, `payments[]` com o pagamento da fatura anterior e pagamento que só existe na conta corrente.

As regras abaixo foram simuladas, só em leitura, em `valora_prod_copy`: as duas faturas pagas saem da projeção, a fatura em aberto dos dois cartões volta a aparecer e os outros cartões não mudam.

## Goals / Non-Goals

**Goals:**
- Fatura paga aparece paga na primeira sincronização em que o pagamento existir em qualquer um dos lados.
- Nunca abater de uma fatura o pagamento de outra.
- Mostrar o vencimento real do que está atrasado.

**Non-Goals:**
- Adivinhar pagamento parcial pela conta corrente ou marcar fatura como paga à mão.

## Decisions

**1. Aceitar `account_transfer` só no extrato do cartão.** Uma entrada de transferência num cartão de crédito é pagamento. Mudar o mapa do Pluggy afetaria transferências comuns entre contas; texto da descrição muda por banco.

**2. Filtrar `payments[]` pela data, no `PluggyClient`.** Conta o pagamento com `paymentDate` posterior ao fechamento. Sem `paymentDate` ou sem fechamento, conta como hoje. É a mesma fronteira do ciclo já usada no extrato. O `raw` continua intacto, e a sincronização regrava a fatura.

**3. Débito na conta corrente só com casamento exato.** Mesma conexão, categoria `credit_card_payment`, valor igual ao total e data no ciclo `(fechamento, próximo fechamento]`. Se o débito casar com faturas de dois cartões, nenhuma é quitada: é melhor mostrar atrasada do que esconder uma dívida. O cartão oculto entra nessa comparação, porque o débito pode ter sido dele. O valor pago é o maior entre as três fontes, nunca a soma.

**4. `dueDate` separado de `date` no lançamento.** `date` é o dia em que o valor entra na conta do saldo e continua sendo hoje para atrasados; o gráfico e o menor saldo dependem dele. `dueDate` é a data original, e é a que a lista mostra.

## Risks / Trade-offs

- [Estorno ou crédito classificado como transferência no cartão] → contaria como pagamento; trocar a categoria em Transações desfaz.
- [Débito de mesmo valor que não era daquela fatura] → exige mesmo banco, categoria, valor em centavos e ciclo iguais; trocar a categoria desfaz.
- [Pagamento de valor diferente do total] → segue dependendo do extrato do cartão, como hoje.

## Migration Plan

Sem migração. Deploy normal (`infra/scripts/deploy.sh`); a próxima sincronização corrige `paid_cents`.
