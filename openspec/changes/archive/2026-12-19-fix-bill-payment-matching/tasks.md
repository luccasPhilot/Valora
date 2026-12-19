## 1. Valor pago da fatura

- [x] 1.1 Aceitar `account_transfer` em `findPayments`, com testes de integração: entrada em "Transferência entre contas" quita a fatura e estorno em outra categoria não
- [x] 1.2 Ler `paymentDate` no schema da fatura e ignorar no `PluggyClient` o pagamento com data até o fechamento, com testes: antes, no dia, depois do fechamento, sem data e fatura sem fechamento
- [x] 1.3 Buscar no repository as saídas de "Pagamento de fatura" das contas do mesmo banco e casá-las numa função pura, com testes: valor exato, um centavo de diferença, fora do ciclo, outro banco e dois cartões com o mesmo total
- [x] 1.4 Incluir os cartões ocultos do mesmo banco na comparação do débito, com teste

## 2. Data dos atrasados

- [x] 2.1 Adicionar `dueDate` aos lançamentos da projeção (função pura, rota e testes), mantendo `date` e o cálculo do saldo
- [x] 2.2 Atualizar o schema e a lista do Planejamento no frontend para mostrar `dueDate`, com teste de fatura vencida ontem
- [x] 2.3 Conferir a tela em 320, 390, 768, 1024 e 1440 px, nos dois temas, com os estados carregando, vazio e erro

## 3. Conferência

- [x] 3.1 Rodar `typecheck`, `lint`, `format:check` e `test` no `backend/` e no `frontend/`, e conferir que `git ls-files --eol` não lista CRLF
- [x] 3.2 Contra `valora_prod_copy`, só em leitura e sem sincronizar, conferir que as duas faturas pagas saem da projeção e que os outros cartões não mudam; nenhum valor ou descrição real vai para testes, fixtures ou docs

## 4. Documentação

- [x] 4.1 Atualizar `docs/01-produto.md`, a decisão em `docs/03-arquitetura.md` e a observação de `paid_cents` em `docs/04-modelo-de-dados.md`
