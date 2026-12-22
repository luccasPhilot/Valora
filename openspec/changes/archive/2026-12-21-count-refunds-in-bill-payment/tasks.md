## 1. Regra

- [x] 1.1 `bill-payments.ts`: função pura `settleWithRefunds` (pagamento no ciclo, estornos do dia seguinte ao fechamento até o último pagamento, soma exata, `paidCents` igual ao total); testes unitários dos cenários de "Fatura quitada com estorno", mais fatura sem fechamento e listas vazias
- [x] 1.2 `credit-card-bills.repository.ts`: `findRefunds` (entradas do cartão em categorias `kind = 'expense'`, depois de uma data); teste de integração com categoria de despesa, de receita, de pagamento, sem categoria e de outro cartão

## 2. Uso

- [x] 2.1 `credit-card-bills.service.ts`: `findBillsByCard` lê os estornos com os pagamentos e aplica a regra depois de `applyCardPayments`; testes de rota de `GET /credit-card-bills` com o caso de agosto e com a diferença que não fecha, e os testes existentes continuam passando
- [x] 2.2 Testes de integração do efeito: a compra parcelada vira `finished` em `GET /installment-purchases`, e a fatura quitada com estorno não entra como atrasada em `GET /projection`

## 3. Verificação

- [x] 3.1 Conferir na `valora_prod_copy` local (só leitura, sem tocar no servidor): só a fatura de agosto do GOLD muda de situação, a compra de 23/06 passa a quitada e nenhuma compra fica em andamento. Anotar o resultado no design
- [x] 3.2 `typecheck`, `lint`, `format:check` e `test` no `backend/` (com Docker para a integração); `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 4. Documentação

- [x] 4.1 `docs/01-produto.md`, "Quando a fatura está paga": a regra do estorno. `docs/03-arquitetura.md`, decisão "Valor pago da fatura completado pelo extrato do cartão": `settleWithRefunds` e o porquê do valor exato. `docs/07-roadmap.md`: nenhum item novo; conferir que Faturas do cartão e Parcelamentos continuam `[x]`
