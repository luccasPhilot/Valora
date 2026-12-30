## 1. Confirmar a causa

- [x] 1.1 Com o backup de produção de 28/12/2026 restaurado numa base separada, conferir só com contagens a causa do sumiço. Resultado: não era lista vazia, e sim as 8 posições marcadas de uma vez como `TOTAL_WITHDRAWAL`; a proposta foi revista

## 2. Banco

- [x] 2.1 Acrescentar `investmentsHeldFrom` a `connections` em `schema.ts` e gerar a migration com `npm run db:generate`
- [x] 2.2 Acrescentar à migration o reparo da decisão 6 do design, com teste de integração para cada cenário de `database-schema`
- [x] 2.3 Aplicar a migration na base restaurada da tarefa 1.1 e comparar as contagens de posições e fotos antes e depois

## 3. Sincronização

- [x] 3.1 Escrever os testes dos cenários de `open-finance-sync` (todas resgatadas de uma vez, lista vazia, dias seguidos, banco já zerado, volta com os mesmos ids, volta com ids novos) e ver falharem os que mudam
- [x] 3.2 Aplicar a regra em `saveInvestments` e no `InvestmentsRepository` da sincronização: manter e marcar quando nada vem com saldo, limpar a marca quando vier algum com saldo
- [x] 3.3 Testar que, em 31/12, as posições mantidas contam no alerta `year_end_snapshot_pending`

## 4. API

- [x] 4.1 Acrescentar `heldConnections` a `GET /investments`, com testes
- [x] 4.2 Criar `POST /connections/:id/investments-redemption`, com transação única e testes de sucesso, `NOT_FOUND` e `CONFLICT`

## 5. Frontend

- [x] 5.1 Atualizar os schemas e funções em `frontend/src/lib/api/`, com testes
- [x] 5.2 Com as skills `frontend-design` e `ui-ux-pro-max` carregadas, criar o aviso e a confirmação "Resgatei tudo", atualizando investimentos, patrimônio, metas e contas depois de confirmar; testar aviso, confirmar, cancelar e erro
- [x] 5.3 Conferir a tela em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro, com os estados carregando, vazio e erro, sem rolagem horizontal

## 6. Verificação

- [x] 6.1 Rodar `typecheck`, `lint`, `format:check`, `test` e `build` em `backend/` e `frontend/`, e conferir que não há arquivo com CRLF

## 7. Documentação

- [x] 7.1 Ajustar o requisito "Investimentos e foto diária" da change `add-investment-returns`, para que ela não traga de volta a regra antiga
- [x] 7.2 Atualizar `docs/01-produto.md` (aviso e "Resgatei tudo"), `docs/02-open-finance.md`, `docs/03-arquitetura.md` (passo 6, rotas e "Decisões"), `docs/04-modelo-de-dados.md` (coluna e regra) e `docs/08-revisao-e-proximas-fases.md` (S4). Os itens da Fase 3 de `docs/07-roadmap.md` já estão marcados como feitos
