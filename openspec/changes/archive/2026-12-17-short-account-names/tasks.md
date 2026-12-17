## 1. Nome curto da conta na sincronização

- [x] 1.1 Em `backend/src/modules/sync/sync.service.ts`, criar a função pura do nome curto da conta, ao lado de `shortInstitutionName`: `checking` e `savings` reconhecidos pelo catálogo ganham o nome da marca, e o resto fica como veio. Fazer o `saveAccounts` gravar as contas com esse nome.
- [x] 1.2 Testes de integração em `backend/test/integration/sync.test.ts`, com o Pluggy mockado pelas respostas gravadas:
  - as contas correntes dos três itens das fixtures ficam com "Santander", "PicPay" e "Inter";
  - um cartão que cita o banco ("PicPay Card Visa") continua com o nome do produto;
  - um nome fora do catálogo fica sem espaços nas pontas;
  - uma conta gravada antes com o nome longo ("Banco Sofisa S.A.") passa ao curto, e o `raw` continua com o nome original;
  - a conta "Dinheiro" não muda.
- [x] 1.3 Teste de integração da rota de transações: depois da sincronização, o item traz a conta com o nome curto.

## 2. Conferência

- [x] 2.1 Rodar `typecheck`, `lint`, `format:check` e `test` no backend. Confirmar que o front não mudou e que nenhum arquivo ficou com CRLF.
- [x] 2.2 Na cópia do banco de produção (`valora_prod_copy`), passar os nomes e tipos reais das contas pela regra (só nomes, nada de valores): as quatro contas correntes viram "Inter", "Santander", "Banco Sofisa" e "PicPay", e os quatro cartões ficam como estão. A conferência na tela fica para depois do deploy, porque o `.env` de desenvolvimento usa o sandbox do Pluggy e não sincroniza os itens reais.

## 3. Documentação

- [x] 3.1 Em [docs/04-modelo-de-dados.md](../../../docs/04-modelo-de-dados.md), acrescentar à tabela de diferenças do Meu Pluggy a linha do nome da conta corrente e poupança.
- [x] 3.2 Em [docs/07-roadmap.md](../../../docs/07-roadmap.md), criar e marcar o item "Nome curto nas contas correntes e poupanças" (`short-account-names`) logo abaixo do item da `brand-logos`.
