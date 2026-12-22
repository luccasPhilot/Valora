## 1. Regra da fatura aberta (backend)

- [x] 1.1 `installment-purchases/bill-cycle.ts`: função pura `openBillMonth`, ao lado de `assignBill`; testes unitários com a última fatura paga, vencimento seguinte já passado, virada de ano, dia 31, fatura sem fechamento e cartão sem faturas
- [x] 1.2 `credit-card-bills/bill-selection.ts`: função pura do valor da fatura aberta (limite usado, parcelas seguintes, fatura paga e ainda não liberada, nunca negativo); testes unitários dos cenários de "Fatura aberta a partir do saldo da conta", mais crédito no cartão e saldo zero
- [x] 1.3 `credit-card-bills.service.ts`, rota e DTO: quanto da última fatura só o débito na conta quitou, parcelas separadas pelo mês da fatura e `currentBillInstallments`; testes de integração de `GET /credit-card-bills` com a compra de 17/12 nas cinco datas do design, fatura fechada pendente, fatura vencida, fatura paga só na conta e compra em 24x. Revisar os testes que fixam "só as previstas"
- [x] 1.4 Efeito na projeção: teste de integração de `GET /projection` em 02/01/2027 descontando `13068`, e não `39204`

## 2. Contas e patrimônio (backend)

- [x] 2.1 `CreditCardBillsService`: calcular também os cartões ocultos, com `overview()` devolvendo só os não ocultos, e um método com o que falta pagar da fatura atual por cartão; testes com cartão oculto, fatura parcialmente paga e banco arquivado
- [x] 2.2 `accounts`: `currentBillCents` em `GET /accounts` e `PATCH /accounts/:id`, `openCreditCardBillsCents` pela soma dele, e a soma do limite usado com nome próprio em `AccountTotals`; testes unitários dos totais e testes de rota dos cenários de `accounts-view`
- [x] 2.3 `net-worth`: usar a soma do limite usado; testes de integração de que `GET /net-worth` e `GET /dashboard` continuam com os mesmos valores numa conta com compra parcelada

## 3. Telas (frontend, com as skills `/frontend-design:frontend-design` e `/ui-ux-pro-max`)

- [x] 3.1 Schemas Zod de `/accounts` e `/credit-card-bills` em `src/lib/api/` e os dados de teste
- [x] 3.2 Faturas: a frase das parcelas que já estão na fatura atual, "Nenhuma parcela depois dela." e a lista sem barras; testes com valores ocultos, vazio e erro
- [x] 3.3 `BillMonthBars` vira `BillMonthList`, usada também em "Comprometido por mês" de Parcelamentos; testes da tela
- [x] 3.4 Contas: linha e painel do cartão com `currentBillCents`; testes da tela
- [x] 3.5 Patrimônio e relatório: "Dívida nos cartões" na linha, na legenda, no tooltip, na tabela, no resumo para leitor de tela e nas notas; testes das duas telas
- [x] 3.6 Conferir Faturas, Parcelamentos, Contas, Investimentos e o relatório de patrimônio em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro, com carregando, vazio e erro, sem rolagem horizontal
- [x] 3.7 `src/lib/query-keys.ts`: lançar, editar ou excluir uma transação, trocar a categoria e salvar uma regra marcam Contas como desatualizada, porque a fatura do cartão depende dos pagamentos; trocar a categoria marca também Faturas e a projeção. Testes do mapa

## 4. Verificação

- [x] 4.1 Numa cópia temporária da `valora_prod_copy` (sem tocar no servidor), comparar antes e depois em 19/12, 22/12 e 02/01: só o GOLD muda, o patrimônio fica igual, e Contas, Faturas, Parcelamentos e a projeção concordam. Anotar o resultado no design e apagar a cópia
- [x] 4.2 `typecheck`, `lint`, `format:check` e `test` no `backend/` (com Docker para a integração) e no `frontend/`; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 5. Documentação

- [x] 5.1 `docs/01-produto.md` ("Patrimônio": fórmula, o que entra e o que não entra, e a evolução nos relatórios), `docs/02-open-finance.md` (o saldo do cartão é o limite usado, com o link do Pluggy), `docs/03-arquitetura.md` (rotas `/accounts`, `/credit-card-bills` e `/net-worth`, decisão nova da fatura aberta e a de "Parcelas futuras"), `docs/04-modelo-de-dados.md` ("Saldo do cartão" e `accounts.balance_cents`), `docs/06-design-system.md` (nome "Dívida nos cartões") e o Purpose de `openspec/specs/net-worth/spec.md`. `docs/07-roadmap.md`: a fórmula do patrimônio; nenhum item novo, conferir que os três continuam `[x]`
