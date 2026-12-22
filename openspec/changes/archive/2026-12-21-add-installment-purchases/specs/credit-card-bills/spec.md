## MODIFIED Requirements

### Requirement: Parcelas futuras
A resposta MUST trazer, por cartão, as parcelas futuras somadas pelo mês de vencimento da fatura, do mês atual até 11 meses à frente. As compras, as parcelas previstas e a fatura de cada parcela MUST seguir as regras de `installment-purchases`: compras separadas pela data da compra, parcelas restantes previstas a partir da parcela recebida de maior número, uma por mês, no mesmo dia do mês (ou no último dia, em meses mais curtos), e cada parcela na fatura do ciclo em que cai. Só as parcelas previstas entram, porque as recebidas já estão na fatura atual ou nas próximas. Compras com `installment_total` nulo ou 1 MUST NOT gerar parcelas futuras. Cada mês MUST dizer se alguma parcela dele tem fatura estimada.

#### Scenario: Compra em 3 vezes na parcela 1
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, e tem a parcela 1 de 3 de "LOJA X" de R$ 100,00, em 15/11/2026
- **THEN** as parcelas futuras são `10000` na fatura de janeiro de 2027 e `10000` na de fevereiro de 2027

#### Scenario: Compra depois do fechamento
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, e a parcela 1 de 3, de R$ 130,68, é de 17/12/2026
- **THEN** as parcelas futuras são `13068` em fevereiro de 2027 e `13068` em março de 2027

#### Scenario: Última parcela
- **WHEN** a parcela mais recente é 3 de 3
- **THEN** a compra não gera parcelas futuras

#### Scenario: Dia 31 em mês curto
- **WHEN** a parcela 1 de 3 foi em 31/01/2027
- **THEN** a parcela 2 é prevista em 28/02/2027

#### Scenario: Compra à vista
- **WHEN** a transação não tem parcelas
- **THEN** ela não entra nas parcelas futuras

#### Scenario: Parcelas com centavos diferentes
- **WHEN** a parcela 1 de 3 foi de R$ 60,00 e a parcela 2 de R$ 59,98, com a mesma data de compra
- **THEN** as duas pertencem à mesma compra e a parcela 3 é prevista com `5998`

#### Scenario: Duas compras iguais em dias diferentes
- **WHEN** o cartão tem a parcela 1 de 3 de "LOJA X", de R$ 50,00, com data de compra 02/11/2026, e outra igual com data de compra 20/11/2026
- **THEN** as duas geram parcelas futuras, e não uma só

### Requirement: Tela de faturas do cartão
A tela `/contas/:accountId/faturas` MUST mostrar a fatura atual (valor, vencimento, situação com ícone e texto), as próximas faturas e as parcelas futuras pelo mês da fatura ("Fatura de fev. 2027"). Mês com fatura estimada MUST dizer "estimada". A seção de parcelas futuras MUST ter o link "Ver parcelamentos", que abre `/parcelamentos?cartao=<accountId>`. O painel do cartão na tela de Contas MUST ter a ação "Ver faturas". A tela MUST ter os estados carregando, vazio e erro, funcionar de 320 px até 1440 px e respeitar "Ocultar valores".

#### Scenario: Fatura vencida
- **WHEN** a fatura atual está vencida e não paga
- **THEN** a tela mostra a situação "Vencida" com ícone e texto, sem depender só da cor

#### Scenario: Sem parcelas futuras
- **WHEN** o cartão não tem compras parceladas em andamento
- **THEN** a seção de parcelas mostra o estado vazio, não um gráfico zerado

#### Scenario: Ver parcelamentos do cartão
- **WHEN** o usuário toca em "Ver parcelamentos" na tela de faturas do GOLD
- **THEN** a tela Parcelamentos abre filtrada pelo GOLD

#### Scenario: Erro de carregamento
- **WHEN** a API falha ou devolve uma resposta fora do formato
- **THEN** a tela mostra o estado de erro com a ação "Tentar de novo"
