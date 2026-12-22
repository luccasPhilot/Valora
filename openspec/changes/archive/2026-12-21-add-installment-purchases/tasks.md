## 1. Banco e sincronização

- [x] 1.1 Acrescentar `purchaseDate` (`date('purchase_date')`, nula) em `transactions` no `backend/src/db/schema.ts` e gerar a migration com `npm run db:generate`
- [x] 1.2 Na mesma migration, preencher `purchase_date` a partir de `raw->'creditCardMetadata'->>'purchaseDate'`, convertido para o dia em `America/Sao_Paulo`, só com data válida; teste de integração (Testcontainers) com compra às 14:40 UTC, compra às 01:30 UTC e transação sem o campo
- [x] 1.3 `pluggy.schemas.ts`: `purchaseDate` opcional em `creditCardMetadata`; `PluggyClient` converte para o dia em São Paulo (data inválida vira nula); `sync.types.ts` ganha `purchaseDate`; testes unitários com fixture gravada e anonimizada
- [x] 1.4 `transactions.repository.ts` (sync) grava e atualiza `purchase_date` no insert e no `ON CONFLICT`; teste de integração: sincronizar duas vezes não duplica e mantém a data

## 2. Regras puras de parcelas

- [x] 2.1 `purchase-grouping.ts`: chave (cartão + `purchase_date` + descrição normalizada + total), chave antiga sem `purchase_date`, uma parcela por número (postada vence; depois a mais recente), estornos e `installment_total` 1 ou nulo fora; testes de cada cenário de "Compras parceladas a partir das parcelas" e "Uma parcela por número"
- [x] 2.2 `bill-cycle.ts`: calendário de faturas de um cartão (gravadas + estimadas pelo dia do último fechamento e vencimento, último dia do mês em mês curto) e `assignBill`; testes: antes, no dia e depois do fechamento, fatura não gravada, cartão sem faturas, fechamento no dia 31
- [x] 2.3 `installment-schedule.ts`: parcelas previstas, anteriores ao histórico, situação (`received`, `projected`, `before_history`), paga ou não, totais, parcelas pagas, data da compra, mês da última parcela e `active`/`finished`; testes com 3 × `13068`, 6 parcelas a partir da 3ª, centavos diferentes, última fatura aberta e fronteira zero (nenhuma paga, todas pagas)
- [x] 2.4 `commitment.ts`: meses do atual até 11 à frente pela fatura (sem meses zerados), `remainingCents`, `activeCount`, `lastMonth`, limite por cartão com percentual (nulo sem limite); testes do cenário de dezembro, lista vazia e cartão sem limite
- [x] 2.5 `CreditCardBillsService.billsWithStatus(accountIds, today)`: faturas por cartão com a situação efetiva (`billStatus` + `applyCardPayments` + `findBillsPaidByDebit`), reaproveitado pela tela de faturas e pelo módulo novo; testes de integração existentes continuam passando
- [x] 2.6 Conferir na `valora_prod_copy` local (só leitura, sem tocar no servidor): 7 compras, `purchase_date` preenchida nas parcelas, cada parcela na fatura do ciclo, e a soma das parcelas de cada fatura não passa do total dela. Anotar o resultado (só contagens) no design

## 3. API `installment-purchases`

- [x] 3.1 `installment-purchases.repository.ts`: uma consulta das parcelas de saída dos cartões não ocultos de bancos ativos, com conta, categoria e marca; teste de integração com cartão oculto, banco arquivado e transação manual
- [x] 3.2 `installment-purchases.service.ts`: lista (status, cartão, ordem, paginação em memória), detalhe por id de qualquer parcela (404 `NOT_FOUND` para os outros), resumo; testes unitários com repositório e faturas mockados só na borda do banco
- [x] 3.3 `installment-purchases.routes.ts`: Zod em `page`, `limit` (padrão 30, máximo 100), `status`, `accountId` (400 `VALIDATION_ERROR` se não for cartão) e `:id`; DTOs sem `raw`; registrar no `app.ts`; testes de rota (`inject`) para 200, 400 e 404
- [x] 3.4 `installmentPurchaseId` em `GET /transactions` e `/transactions/:id`: mapa da página em uma consulta, sem N+1; testes de parcela, estorno parcelado e transação à vista
- [x] 3.5 `credit-card-bills.service.ts` passa a usar `installment-schedule.ts` + `bill-cycle.ts` (só as previstas, pelo mês da fatura, com `isEstimated` por mês); apagar `installment-projection.ts` e mover os cenários para os testes novos; testes dos cenários modificados de "Parcelas futuras"

## 4. Contrato no front

- [x] 4.1 `frontend/src/lib/api/installment-purchases.ts`: schemas Zod da lista, do detalhe e do resumo, e as funções de busca; testes de resposta válida e fora do formato
- [x] 4.2 `frontend/src/lib/api/transactions.ts`: `installmentPurchaseId` nulo; `frontend/src/lib/api/credit-card-bills.ts`: `isEstimated` em cada mês; testes atualizados
- [x] 4.3 Queries do TanStack Query em `features/installment-purchases/` (chaves por status, cartão e página) e invalidação depois da sincronização, como as faturas

## 5. Tela Parcelamentos

- [x] 5.1 Carregar `/frontend-design:frontend-design` e `/ui-ux-pro-max`; seguir `docs/06-design-system.md` acima das skills
- [x] 5.2 Rota `/parcelamentos` (lazy) e item "Parcelamentos" (ícone `layers`) no grupo "Planejamento", depois de Metas; título da aba "Parcelamentos | Valora"; teste do menu e do item ativo
- [x] 5.3 Herói "Falta pagar em parcelas", "Comprometido por mês" (lista de barras numa cor só) e "Limite ocupado por parcelas"; testes com os valores do cenário de dezembro e com "Ocultar valores"
- [x] 5.4 Filtro "Cartão" com `?cartao=<id>`; teste de que o filtro muda o resumo e as listas e sobrevive ao recarregar
- [x] 5.5 Lista "Em andamento" (linha com selo "1 de 3", progresso, pago e falta, última parcela; 5 primeiras e "Mostrar mais N") e seção recolhida "Quitadas (N)" com paginação; testes
- [x] 5.6 Estados carregando (skeleton no formato), vazio ("Nenhuma compra parcelada em andamento") e erro ("Tentar de novo"), nos temas claro e escuro; testes dos três

## 6. Detalhe da compra

- [x] 6.1 Painel `Sheet`/`Dialog` com uma rolagem só: cabeçalho com total como despesa, "3x de R$ 130,68 · parcela 1 de 3", "Comprada em", "Parcelas pagas N de M" com barra, pago e falta
- [x] 6.2 Lista vertical "Parcelas", com fatura (e "estimada"), valor e situação com ícone e texto; parcela atual em `secondary`; parcela recebida abre o detalhe da transação; testes de cada situação e de "Antes do histórico"
- [x] 6.3 Linhas "Categoria" e "Cartão"; estados carregando e erro dentro do painel; teste de compra inexistente (404)
- [x] 6.4 Em `transaction-detail.tsx`, a linha "Parcela" vira "Ver compra parcelada" quando houver `installmentPurchaseId`; teste com e sem o id

## 7. Tela de Faturas

- [x] 7.1 `future-installments.tsx`: rótulo "Fatura de <mês>", "estimada" quando for, e o link "Ver parcelamentos" para `/parcelamentos?cartao=<accountId>`; atualizar `credit-card-bills-page.test.tsx`

## 8. Verificação

- [x] 8.1 Conferir Parcelamentos, o detalhe e Faturas em 320, 390, 768, 1024 e 1440 px, nos dois temas, sem rolagem horizontal, com situação e progresso em texto acessível (nomes e rótulos cobertos por testes; sem teste com leitor de tela real)
- [x] 8.2 Com a `valora_prod_copy` local no backend de desenvolvimento, conferir à mão a compra "MP EAYZBASIC" (quitada, total R$ 179,96) e as compras em andamento contra a fatura do banco
- [x] 8.3 `typecheck`, `lint`, `format:check` e `test` no `backend/` (com Docker para a integração) e no `frontend/`; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 9. Documentação

- [x] 9.1 `docs/04-modelo-de-dados.md`: coluna `purchase_date`; `docs/03-arquitetura.md`: reescrever "Parcelas futuras calculadas na leitura", acrescentar "Compras parceladas calculadas na leitura", "Fatura da parcela pelo ciclo, não pelo `billForecastDate`" e a exceção de paginação do `summary`, e o módulo novo na estrutura
- [x] 9.2 `docs/01-produto.md`: seção "Parcelamentos" com as regras de paga, estimada e antes do histórico; ajustar a linha das faturas ("parcelas futuras por mês de fatura")
- [x] 9.3 `docs/06-design-system.md`: "Parcelamentos" no grupo "Planejamento" da tabela do menu, e as linhas "Linha de compra parcelada" e "Detalhe da compra parcelada" na tabela de componentes
- [x] 9.4 `docs/08-revisao-e-proximas-fases.md`: D3 resolvido; "Parcelas como compromisso" com a parte feita e a renda comprometida pendente. `docs/07-roadmap.md`: item "Parcelamentos" na Fase 2, marcado `[x]`
