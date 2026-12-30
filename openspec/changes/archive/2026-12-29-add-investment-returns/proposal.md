## Why

A tela Investimentos mostra quanto você tem, mas não quanto isso rende. Falta a primeira pergunta de qualquer carteira: quantos por cento ao ano o dinheiro está rendendo, e isso é mais ou menos que o CDI?

Os dados já chegam pelo Open Finance: taxa contratada, valor aplicado, valor bruto, imposto e vencimento de cada título. Hoje eles ficam só no JSON bruto, que cada sincronização sobrescreve, então o histórico deles se perde todo dia.

## What Changes

- **"Rende por ano", da carteira e de cada posição.** A taxa vem do que foi contratado ("108% do CDI", "IPCA + 7,45%", "12,5% a.a.") e dos índices oficiais de hoje. A da carteira é a média ponderada pelo saldo, com o equivalente em "% do CDI", e a tela sempre diz quanto da carteira entrou na conta. É a taxa bruta, antes do imposto de renda.
- **"Já rendeu", da carteira e de cada posição.** O valor atual, já sem o imposto, menos o valor aplicado, em reais e em percentual. Conta desde cada aplicação, e não só no ano. Também mostra quanto da carteira entrou na conta.
- **Fundos com a rentabilidade de 12 meses** que o Pluggy informa, comparada com o CDI do mesmo período. Fundo do Open Finance não tem taxa contratada, então fica fora da média da carteira.
- **Gráfico circular da composição, por tipo ou por instituição.** Um por vez, dentro do cartão do total, com um botão que troca o gráfico. Toma o lugar da barra por tipo. A legenda traz o nome, o valor e o percentual, e as fatias têm animação ao abrir, na troca e com o mouse em cima.
- **Rendimento negativo em vermelho,** na linha, no cartão do total e no detalhe.
- **Detalhe da posição.** Tocar numa posição do Open Finance abre um painel só de leitura com aplicado, bruto, IR, IOF, líquido, taxa, data da compra, vencimento e emissor.
- **Linhas que se distinguem.** Cada posição ganha a taxa, o vencimento e quanto já rendeu. Hoje vários CDBs do mesmo banco aparecem com o mesmo nome. A fatia da posição no total sai da linha e vai para o detalhe (na posição manual, para o painel de edição).
- **Índices do Banco Central.** CDI, Selic e IPCA vêm da API pública do Banco Central, ficam na tabela nova `market_indices` e são atualizados a cada sincronização. Nenhum dado seu sai do servidor, e uma falha ali não muda o resultado dos bancos.
- **Valor aplicado, taxa e vencimento nas posições manuais (opcionais).** Você digita uma vez, e a posição entra nas mesmas contas: as da INCO em "Rende por ano" e em "Já rendeu"; a da Binance só em "Já rendeu", porque cripto não tem taxa. O valor atual continua digitado por você.
- **Vencimento passado.** A linha passa a dizer "Venceu em", e a posição sai de "Rende por ano" até você encerrar ou mudar a data.
- **Histórico guardado desde já.** A foto diária de cada investimento passa a ter também o valor aplicado, o bruto e o preço unitário. É a base da rentabilidade mês a mês, que vem depois.

Não há chamada nova ao Pluggy nem dependência nova.

### Contraria documentos (a decisão é do usuário)

Se a change for aprovada, estes trechos mudam junto com ela:

- **`docs/01-produto.md`, "Investimentos":** "Não mostra rentabilidade. O Valora guarda só a posição, e a variação dela mistura aporte e rendimento." Passa a mostrar. O motivo deixa de valer porque o banco informa o valor aplicado de cada título, então aporte e rendimento ficam separados.
- **`CLAUDE.md`, regra 9, e `docs/01-produto.md`, "Posições manuais":** a posição manual "não calcula rentabilidade". Passa a mostrar quanto rende por ano, pela taxa que você digitar, e quanto já rendeu, pelo valor aplicado que você digitar. Continua sem cotação, sem valor atual calculado e sem ser carteira com saldo.
- **`docs/03-arquitetura.md`, "Decisões":** "Posição manual guarda só o valor, em reais". Passa a guardar também o valor aplicado, a taxa e o vencimento, quando você informar.
- **`docs/03-arquitetura.md`, "Sai do servidor só o necessário":** entra a consulta ao Banco Central, que não leva nenhum dado seu.
- **`docs/06-design-system.md`, "Formatos":** percentual tem no máximo uma casa. Taxas (a contratada, a taxa ao ano e os índices) passam a ter até duas ("IPCA + 7,45%", "13,65% a.a."), como no contrato e no mercado. Rendimento, fatia e "% do CDI" calculado continuam com uma.

Mais dois trechos mudam a pedido do usuário, feito em 29/12/2026 depois de ver a tela pronta:

- **`CLAUDE.md`, "Interface", e `docs/06-design-system.md`, "Valores financeiros":** vermelho "só para estouro, erro e saldo negativo". Passa a valer também para investimento que rendeu negativo.
- **`docs/06-design-system.md`, "Paleta de gráficos" e "Gráficos":** rosca não usa a paleta de oito cores, e partes de um total viram barras. A tela Investimentos vira a exceção, com cores escolhidas para que duas fatias vizinhas nunca se confundam. "Gastos por categoria" continua em barras, numa cor só.

### Roadmap

O roadmap não tem um item de rentabilidade. A última tarefa acrescenta **"Rentabilidade dos investimentos"** à Fase 3 de `docs/07-roadmap.md` e o marca como feito.

Em `docs/08-revisao-e-proximas-fases.md`, Fase 6, a change entrega **"Índices de mercado"** e a primeira parte de **"Aportes × rendimento × CDI"** (o rendimento desde a compra). Também responde à pendência **P3**: os campos reais de renda fixa foram conferidos (veja o design).

## Capabilities

### New Capabilities

- `market-indices`: séries de CDI, Selic e IPCA do Banco Central, atualização na sincronização e as taxas de referência calculadas a partir delas.
- `investment-returns`: taxa ao ano de cada posição e da carteira, rendimento desde a compra, rentabilidade de 12 meses dos fundos e a parte da carteira que cada número cobre.

### Modified Capabilities

- `investments-view`: a lista traz taxa, rendimento, aplicado, imposto, datas e emissor; o cartão do total mostra a taxa ao ano e quanto a carteira já rendeu; um gráfico circular mostra a composição por tipo ou por instituição, com um botão que troca; a posição do Open Finance abre um detalhe só de leitura.
- `manual-investments`: valor aplicado, taxa e vencimento opcionais no cadastro e na edição; valor aplicado na foto diária.
- `open-finance-sync`: a sincronização grava os campos de rentabilidade de cada investimento e a foto do dia com aplicado, bruto e preço unitário.
- `database-schema`: colunas novas em `investments` e em `investment_snapshots`, e a tabela `market_indices`.
- `value-formatting`: taxas de investimento com até duas casas decimais; os outros percentuais continuam com uma.

## Impact

- **Banco:** uma migration com colunas nulas em `investments` e `investment_snapshots`, a tabela `market_indices` e o preenchimento das posições já gravadas a partir do `raw`.
- **Backend:** módulo novo `modules/market-indices/` (único ponto que fala com o Banco Central); `modules/investments/` ganha os cálculos e os campos na resposta; `modules/sync/` lê mais campos do Pluggy e ganha o passo dos índices.
- **API:** `GET /api/v1/investments` ganha campos; `POST` e `PATCH /api/v1/investments` aceitam `appliedCents`, `contractedRate` e `dueDate`. Nada é removido.
- **Frontend:** `features/investments/` (cartão do total com o gráfico da composição, linhas, detalhe e formulário), schemas em `frontend/src/lib/api/investments.ts` e uma função de formatação de taxa em `frontend/src/lib/format.ts`.
- **Rede:** o backend passa a chamar `https://api.bcb.gov.br`, uma vez por sincronização para cada série.
- **"Baixar meus dados":** a tabela e as colunas novas entram sozinhas no `.zip`.
- **Documentação:** `CLAUDE.md`, `DESIGN.md` (com o espelho dele, `.impeccable/design.json`), `docs/01` a `docs/04` e `docs/06` a `docs/08`.
- **Change `keep-investments-on-empty-response`:** já implementada e arquivada em 28/12/2026. O requisito que as duas mudam ("Investimentos e foto diária") já parte da spec em vigor, com a regra dos valores mantidos.
- **Dependências:** nenhuma nova.

## Fora do escopo

- **Rentabilidade mês a mês contra o CDI.** Precisa do histórico que esta change começa a guardar; é a próxima change desta linha.
- **Alocação por indexador, vencimento e emissor, com o limite do FGC.** Já prevista como `add-investment-allocation`; passa a ter os dados prontos.
- **Extrato de compras, resgates e juros.** O Pluggy documenta o endpoint de movimentações, mas falta conferir se os seus bancos o preenchem.
- **Cotações, dividendos e proventos.** A carteira não tem ações, FIIs nem ETFs hoje.
- **Taxa líquida de imposto** (para comparar um título isento com um tributado) **e ganho acima da inflação.**
- **Cotação, conversão de moeda e valor atual calculado em posição manual.** A taxa digitada não muda o saldo.
- **Juros e parcelas já recebidos de uma posição manual.** Nas ofertas que pagam no caminho, o valor aplicado fica em branco, e a posição entra só em "Rende por ano".
- **Quanto a carteira rendeu no ano.** O de 2026 não dá para calcular, porque as fotos diárias começaram em novembro. De 2027 em diante dá, a partir da foto de 31/12; fica para outra change.
- **Recomendação de investimento.** O Valora mostra os números e não sugere o que comprar ou resgatar.
- Nenhum item da seção "Fora do escopo" de `docs/01-produto.md` é tocado: continua só leitura, sem IA, sem carteira com saldo e com um único usuário.
