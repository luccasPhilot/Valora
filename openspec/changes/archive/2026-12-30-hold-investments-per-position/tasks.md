## 1. Banco

- [x] 1.1 Acrescentar `heldFrom` a `investments` e remover `investmentsHeldFrom` de `connections` em `schema.ts`, e gerar a migration com `npm run db:generate`; a cópia da marca vem antes da remoção da coluna
- [x] 1.2 Acrescentar à migration o reparo da decisão 5 do design, com teste de integração para cada cenário de `database-schema`

## 2. Sincronização

- [x] 2.1 Escrever um teste que reproduz 29/12 (8 zeradas e 1 nova com saldo, em dois dias seguidos) e vê-lo falhar
- [x] 2.2 Criar a função pura da decisão 2, com testes unitários para cada linha da tabela e para a coleta incompleta
- [x] 2.3 Acrescentar o reconhecimento da posição com outro id (decisão 3), com testes de título igual, título com o mesmo nome e outra data, fundo sem datas e quantidades diferentes
- [x] 2.4 Usar as duas em `saveInvestments` e no `InvestmentsRepository` da sincronização, remover `holdInvestments` e `releaseInvestments`, e cobrir os cenários de `open-finance-sync` com testes de integração
- [x] 2.5 Conferir com teste que o alerta `year_end_snapshot_pending` continua contando as posições mantidas

## 3. API

- [x] 3.1 Montar `heldConnections` a partir das posições, com `positionsCount` e a data mais antiga, com testes
- [x] 3.2 Fazer a confirmação zerar só as posições mantidas, com testes de sucesso com posição nova no mesmo banco, `NOT_FOUND` e `CONFLICT`

## 4. Frontend

- [x] 4.1 Atualizar o schema em `frontend/src/lib/api/investments.ts`, com testes
- [x] 4.2 Com as skills `frontend-design` e `ui-ux-pro-max` carregadas, trocar os textos do aviso e da confirmação, no singular e no plural, com testes, sem mudar a estrutura da tela
- [x] 4.3 Testar que a confirmação atualiza investimentos, patrimônio e conexões (`query-keys.test.ts`), pendência da change anterior
- [x] 4.4 Conferir a tela em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro, com os estados carregando, vazio e erro, sem rolagem horizontal

## 5. Verificação

- [x] 5.1 Aplicar a migration na cópia do dump de 29/12 às 23:41 e comparar com o dump de antes da falha, só com contagens e igualdades
- [x] 5.2 Nessa cópia, simular a resposta de 29/12 por duas sincronizações, com o Pluggy mockado, e conferir que as 8 posições continuam
- [x] 5.3 Rodar `typecheck`, `lint`, `format:check`, `test` e `build` em `backend/` e `frontend/`, e conferir que não há arquivo com CRLF

## 6. Documentação

- [x] 6.1 Atualizar `docs/01-produto.md` (aviso e "Resgatei tudo"), `docs/02-open-finance.md`, `docs/03-arquitetura.md` (passo 6, rotas e "Decisões"), `docs/04-modelo-de-dados.md` (colunas e regra), `docs/06-design-system.md` (texto do aviso) e `docs/08-revisao-e-proximas-fases.md` (S4 e queda parcial). O item da Fase 3 de `docs/07-roadmap.md` já está marcado
