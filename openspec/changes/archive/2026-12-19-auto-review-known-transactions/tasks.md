## 1. Backend

- [x] 1.1 Adicionar `is_auto_reviewed` ao schema e gerar a migration, com teste de que as transações existentes ficam `false`
- [x] 1.2 Criar a função pura `canAutoReview`, com testes: regra, regra para PIX, conhecida, descrição nova, outra categoria no histórico, anterior sem categoria, nenhuma anterior revisada, categoria PIX, sem categoria e possível duplicata
- [x] 1.3 Criar repository e `AutoReviewer` e chamá-lo na sincronização depois da categorização, com testes de integração
- [x] 1.4 Não contar a revisão automática como decisão na troca de pendente por postada, com testes
- [x] 1.5 Devolver `isAutoReviewed` na API e voltar para `false` na troca de categoria (uma e em massa), com testes

## 2. Frontend

- [x] 2.1 Atualizar o schema e mostrar a marca na lista e no detalhe, com testes
- [x] 2.2 Conferir em 320, 390, 768, 1024 e 1440 px, nos dois temas, sem rolagem horizontal

## 3. Conferência e documentação

- [x] 3.1 Rodar `typecheck`, `lint`, `format:check` e `test` nas duas partes, e conferir que `git ls-files --eol` não lista CRLF
- [x] 3.2 Atualizar `docs/01-produto.md`, `docs/03-arquitetura.md`, `docs/04-modelo-de-dados.md` e `docs/06-design-system.md`
