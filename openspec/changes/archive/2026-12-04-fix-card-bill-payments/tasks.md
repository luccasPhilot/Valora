## 1. Regra do valor pago

- [x] 1.1 Criar a função pura `bill-payments.ts` em `backend/src/modules/credit-card-bills/` (ciclo pelo fechamento, `max` entre o Pluggy e o extrato), com testes unitários: sem pagamento no Pluggy, nos dois lugares, em duas partes, parcial, no dia do fechamento e no dia seguinte, no fechamento da fatura seguinte e depois dele, fatura sem fechamento, próxima fatura sem fechamento e listas vazias
- [x] 1.2 Adicionar `findPayments` ao `CreditCardBillsRepository` (consulta única para os cartões: valor positivo, categoria `credit_card_payment`, data posterior ao fechamento mais antigo; sem consulta quando não há fechamento)
- [x] 1.3 Aplicar a função no `CreditCardBillsService` antes de `selectBills`

## 2. Integração

- [x] 2.1 Em `backend/test/integration/credit-card-bills-routes.test.ts`, cobrir: fatura paga só pelo extrato (pagamento pendente, `paid_cents` intacto), fatura em aberto voltando a aparecer, estorno em outra categoria, pagamento de outro cartão, saída na conta corrente e pagamento manual no cartão
- [x] 2.2 Em `backend/test/integration/projection-routes.test.ts`, cobrir que a fatura paga só pelo extrato não entra como atrasada e que a fatura em aberto entra no vencimento estimado
- [x] 2.3 Rodar `typecheck`, `lint`, `format:check` e `test` no `backend/`, e conferir que `git ls-files --eol` não lista CRLF

## 3. Conferência com dados reais

- [x] 3.1 Contra a base `valora_prod_copy`, só em leitura e sem sincronizar, conferir que a fatura com o defeito fica paga, que a fatura em aberto do mesmo cartão aparece e que os outros cartões não mudam; nenhum valor ou descrição real vai para testes, fixtures ou docs

## 4. Documentação

- [x] 4.1 Registrar a regra em `docs/01-produto.md` (quando a fatura é considerada paga), a decisão na tabela "Decisões" de `docs/03-arquitetura.md` e a observação de `paid_cents` em `docs/04-modelo-de-dados.md`; o roadmap não muda, porque o item "Faturas do cartão" já está marcado
