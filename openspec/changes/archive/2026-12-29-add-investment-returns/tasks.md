Os grupos 1 a 3 não mudam a tela e podem ir a produção antes dos outros, para o histórico começar mais cedo.

## 1. Banco

- [x] 1.1 Em `backend/src/db/schema.ts`, acrescentar as colunas de rentabilidade em `investments` (com `CHECK` de `applied_cents` maior que zero) e em `investment_snapshots`, e a tabela `market_indices` (design, decisões 6, 8 e 9)
- [x] 1.2 Gerar a migration com `npm run db:generate` e acrescentar o preenchimento das posições do Open Finance a partir do `raw`, conferindo o tipo do JSON (`jsonb_typeof`, `pg_input_is_valid`) antes de converter, como na migration 0017
- [x] 1.3 Testes de integração (Testcontainers) dos cenários de `database-schema`: posição já gravada, aplicado zero, `raw` em formato inesperado, fotos antigas intactas, `CHECK` do aplicado e do código do índice

## 2. Índices do Banco Central

- [x] 2.1 `modules/market-indices/bcb-client.ts`: as três séries, datas em `dd/MM/yyyy`, schema Zod, tempo máximo de 10 s e `fetch` injetado. Testes: resposta válida, HTML no lugar do JSON, `valor` não numérico, tempo esgotado e endereço só com série, formato e datas
- [x] 2.2 `market-indices.repository.ts`: gravar com upsert por (`code`, `date`) e ler a janela usada nas taxas; teste de integração de duas gravações sem duplicar
- [x] 2.3 `market-rates.ts`, funções puras: CDI e Selic ao ano, CDI de 12 meses e IPCA de 12 meses, com a data de cada um. Testes de todos os cenários de "Taxas de referência"
- [x] 2.4 `market-indices.service.ts`: `refresh()` (18 meses, séries em paralelo, uma falha não impede as outras, log só com o código e o tipo do erro) e `currentRates()`. Testes unitários com o `BcbClient` falso

## 3. Sincronização

- [x] 3.1 `pluggy.schemas.ts` e `pluggy-client.ts`: ler os campos de rentabilidade como opcionais, com formato inesperado virando nulo; reais para centavos só no `PluggyClient`; datas pela regra da data da compra parcelada; `sync.types.ts` atualizado. Testes unitários com respostas anonimizadas: CDB, Tesouro, fundo, aplicado zero e campo em formato inesperado
- [x] 3.2 `sync/investments.repository.ts`: gravar e atualizar as colunas novas no upsert, a foto do dia com aplicado, bruto e preço unitário, e a posição que sumiu com bruto zero e aplicado e preço nulos. O mesmo na foto do "Resgatei tudo" (`saveZeroSnapshots`, em `modules/investments/investments.repository.ts`)
- [x] 3.3 `SyncService`: passo dos índices depois das fotos manuais e antes dos alertas, com a falha isolada; ligar em `sync.module.ts`, `app.ts` e `server.ts`
- [x] 3.4 Testes de integração: sincronizar duas vezes não duplica foto nem índice; Banco Central fora do ar não muda o resultado dos bancos nem impede os alertas; índices atualizados com um banco em falha; cenários de "Investimentos e foto diária"

## 4. Cálculos e API

- [x] 4.1 `modules/investments/investment-returns.ts`, funções puras: taxa ao ano da posição, taxa da carteira com "% do CDI" e cobertura, rendimento da posição e da carteira, 12 meses contra o CDI. Um teste para cada cenário de `investment-returns`
- [x] 4.2 `investments.repository.ts` e `investment-groups.ts` levam os campos novos; `InvestmentsService.view()`, que a rota já usa, passa a juntar também as taxas, e `overview()` continua sem depender dos índices (teste: patrimônio igual com a tabela de índices vazia)
- [x] 4.3 `investments.routes.ts`: schema de resposta com `annualRate`, `gain`, `marketRates` e os campos do item; `raw`, preço unitário e id do Pluggy continuam fora. Testes de integração dos cenários de "Posições de investimento"
- [x] 4.4 `exports-readme.ts`: explicar que as colunas `_percent` e `unit_price` têm casas decimais e não são centavos; conferir no teste da exportação que `market_indices.csv` entra no `.zip`

## 5. Posição manual no backend: valor aplicado, taxa e vencimento

- [x] 5.1 `investments.routes.ts`: `appliedCents`, `contractedRate` (os quatro formatos, com os limites) e `dueDate` no `POST`, no `PATCH` (`null` remove) e na resposta. Testes dos cenários de "Cadastro de posição manual", "Atualização do valor e dos dados" e "Taxa da posição manual"
- [x] 5.2 `investments.repository.ts`: gravar e ler as três informações nas colunas do grupo 1, e o valor aplicado na foto do dia e em `saveManualSnapshots` (nulo na posição encerrada). Testes de integração: posição manual com taxa entrando em `annualRate` e em `gain`, vencida fora de `annualRate`, e sincronização sem alterar nenhum dos três campos

## 6. Frontend: contrato e textos

- [x] 6.1 `frontend/src/lib/api/investments.ts`: schemas Zod dos campos novos e os três campos em `ManualInvestmentInput` e `ManualInvestmentChanges`, com testes; atualizar as respostas de exemplo nos testes que usam `/investments` (Contas, Início, Metas e Investimentos)
- [x] 6.2 `frontend/src/lib/format.ts`: função de taxa com até duas casas, com os testes de `value-formatting`
- [x] 6.3 `investment-labels.ts`: texto da taxa contratada e do vencimento, com um teste para cada formato de "Taxa e vencimento em português" (inclusive prefixado, vencido e indexador desconhecido)
- [x] 6.4 `manual-investment-values.ts`: ler o percentual com vírgula ou ponto, converter a taxa do formulário para o formato da API e de volta, validar e mandar só o que mudou. Testes: os quatro formatos nos dois sentidos, percentual vazio, com três casas e acima do limite, limpar cada campo e valores ocultos sem alterar nada

## 7. Frontend: tela Investimentos

- [x] 7.1 Carregar as skills `/frontend-design:frontend-design` e `/ui-ux-pro-max`; `docs/06-design-system.md` vence qualquer sugestão delas
- [x] 7.2 Cartão "Investimentos": "Rende por ano" e "Já rendeu" com a cobertura, e a linha do CDI e do IPCA com a data. Testes: cobertura parcial e total, só fundos, perda, índices ainda não guardados e valores ocultos
- [x] 7.3 Linhas das posições e "Maiores posições" com taxa, vencimento e rendimento; toda linha abre um painel (detalhe ou edição). Testes: CDBs com o mesmo nome, perda na cor normal e posição sem taxa
- [x] 7.4 Detalhe da posição do Open Finance no painel de leitura já usado em Parcelamentos. Um teste para cada cenário de "Detalhe da posição do Open Finance"
- [x] 7.5 `manual-investment-panel.tsx`: o grupo opcional com "Valor aplicado", "Taxa" e "Vencimento", os textos de ajuda e, na edição, a fatia da carteira e o rendimento. Um teste para cada cenário de "Rendimento no painel da posição manual"
- [x] 7.6 Estados carregando (skeleton no formato novo), vazio e erro, nos temas claro e escuro, com testes

## 8. Verificação

- [x] 8.1 Conferir a tela, o detalhe e o formulário em 320, 390, 768, 1024 e 1440 px, nos dois temas, sem rolagem horizontal, com o saldo, a taxa e o vencimento sempre visíveis; `npm run check:tokens` sem cor em hex
- [x] 8.2 Com a `valora_prod_copy` local no backend de desenvolvimento, conferir só com contagens e percentuais: taxa calculada contra a contratada em cada posição, as duas coberturas iguais às de uma consulta direta no banco (78% cada no backup de 28/12, sem nada digitado nas posições manuais) e a conta do detalhe fechando em todas as posições do Open Finance. Anotar o resultado no design
- [x] 8.3 `typecheck`, `lint`, `format:check` e `test` no `backend/` (com o Docker rodando) e no `frontend/`; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 9. Documentação

- [x] 9.1 `CLAUDE.md`, regra 9: a posição manual pode ter valor aplicado, taxa e vencimento digitados, e com eles mostra quanto rende por ano e quanto já rendeu; o valor atual continua digitado, sem cotação e sem ser carteira com saldo
- [x] 9.2 `docs/01-produto.md`: trocar "Não mostra rentabilidade" pelas regras de "Rende por ano", "Já rendeu", cobertura, fundos e detalhe; em "Posições manuais", o valor aplicado, a taxa, o vencimento e o que fazer com oferta que paga juros ou parcelas; tabela de funcionalidades
- [x] 9.3 `docs/02-open-finance.md`: campos de rentabilidade que chegam de verdade em renda fixa e fundos, e os que vêm nulos
- [x] 9.4 `docs/03-arquitetura.md`: Banco Central no diagrama e em "Sai do servidor só o necessário", passo da sincronização, endpoints (inclusive os três campos de `POST` e `PATCH /investments`), módulo `market-indices`, a linha "Posição manual guarda só o valor, em reais" atualizada e linhas novas em "Decisões" (taxa pelo contrato e não pelo ganho, rentabilidade passada de fundos fora da média, valor atual manual nunca calculado pela taxa, janela de 18 meses, campo de rentabilidade inválido vira nulo)
- [x] 9.5 `docs/04-modelo-de-dados.md`: colunas novas de `investments` (e quais a posição manual usa) e de `investment_snapshots`, tabela `market_indices`
- [x] 9.6 `docs/06-design-system.md`: cartão, linhas e detalhe em "Investimentos", o grupo opcional do painel em "Posição manual de investimento", e a linha de taxa com até duas casas em "Formatos"
- [x] 9.7 `docs/08-revisao-e-proximas-fases.md`: "Índices de mercado" feito, primeira parte de "Aportes × rendimento × CDI" feita e P3 respondida. `docs/07-roadmap.md`: item "Rentabilidade dos investimentos" na Fase 3, marcado `[x]`

## 10. Ajustes pedidos depois de ver a tela (29/12/2026)

- [x] 10.1 Textos curtos: "a.a." e "Bruto" no cartão do total, sem os rótulos visíveis e com "desde a aplicação" no rendimento; "a.a." nas linhas, no detalhe, no CDI e na taxa prefixada; sem "antes do imposto de renda" no detalhe; ajuda da taxa manual com "taxa bruta". Testes atualizados
- [x] 10.2 Rendimento negativo em `destructive`: linha, cartão do total, detalhe, painel da posição manual e 12 meses de um fundo. Testes: perda em vermelho em cada lugar; imposto, desconto e variação do patrimônio na cor de hoje
- [x] 10.3 Gráficos "Por tipo" e "Por instituição" no lugar da barra: soma por instituição, cores pelo número de fatias (design, decisão 13), fatia mínima, legenda e resumo para leitor de tela. Um teste para cada cenário de "Composição em gráficos circulares", inclusive o das cores que se encostam, com as cores lidas do CSS nos dois temas
- [x] 10.4 Cartão do total sem a barra, skeleton no formato novo e conferência em 320, 390, 768, 1024 e 1440 px, nos dois temas, sem rolagem horizontal
- [x] 10.5 Documentação: vermelho no investimento com perda e gráfico circular em `CLAUDE.md`, `docs/06-design-system.md` e `DESIGN.md`; contraste de `destructive` sobre `secondary` na tabela e no teste; textos novos e "desde a aplicação" em `docs/01-produto.md`
- [x] 10.6 `typecheck`, `lint`, `format:check` e `test` no `frontend/`; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 11. Um gráfico por vez, dentro do cartão do total (29/12/2026)

O usuário recusou o desenho do grupo 10: o cartão "Investimentos" volta ao lugar e à forma que tinha, com um gráfico por vez e animações (design, decisões 12 e 13).

- [x] 11.1 Cartão "Investimentos" com o total em cima, os dois números novos e a composição embaixo, ao lado de "Maiores posições" a partir de 1024 px; sem os cartões "Por tipo" e "Por instituição"; skeleton no formato novo
- [x] 11.2 Botão "Tipo | Instituição" trocando o gráfico e a legenda, sem sair do lugar. Testes: gráfico padrão, troca, volta e um gráfico só no cartão
- [x] 11.3 Fatias que se abrem quando o anel aparece e deslizam na troca, em 300 ms, e tudo parado quando o sistema pede menos movimento. O skeleton do patrimônio ganha a altura do cartão pronto, para o anel não descer enquanto se abre. Testes: anel fora da tela, ao aparecer, menos movimento, e a mesma quantidade de arcos nos dois gráficos
- [x] 11.4 Destaque da fatia com o mouse (no anel e na legenda) e com o toque, com o percentual e o nome no meio. Testes: passar, sair, tocar, tocar de novo e trocar de gráfico
- [x] 11.5 Conferir em 320, 390, 768, 1024, 1280 e 1440 px, nos dois temas, sem rolagem horizontal; e com valores em milhões, perda, uma fatia, nove fatias, nome comprido e valores ocultos
- [x] 11.6 Documentação: `docs/06-design-system.md` (gráfico circular, contraste sobre o `secondary`, movimento e "Investimentos"), `docs/01-produto.md` e `docs/07-roadmap.md`
- [x] 11.7 `typecheck`, `lint`, `format:check`, `test` e `build` no `frontend/`; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída

## 12. Ajustes da verificação (29/12/2026)

- [x] 12.1 `docs/06-design-system.md`: os dois trechos que ainda traziam a regra antiga do vermelho incluem o investimento que rendeu negativo. Comentário dos alertas em `sync.service.ts` sem o número do passo, que já estava desatualizado
- [x] 12.2 Especificação do gráfico circular: a garantia das cores que se distinguem vale até nove fatias, como no teste. Da décima em diante, duas cinzas se encostam e quem identifica é a legenda
- [x] 12.3 Testes que conferiam só parte do cenário: foto do dia de uma posição com taxa; sincronização sem posição manual; alertas e resultado dos bancos quando a gravação das fotos falha; destaque inteiro da fatia (espessura, o que fica apagado e o meio do anel), com o mouse e com o toque, no anel e na legenda
- [x] 12.4 `.prettierignore`: arquivos locais da ferramenta Impeccable em `frontend/`, fora do git, para o `format:check` passar também no computador
- [x] 12.5 `typecheck`, `lint`, `format:check` e `test` nas duas partes; `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída
