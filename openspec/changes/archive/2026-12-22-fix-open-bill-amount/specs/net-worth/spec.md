## MODIFIED Requirements

### Requirement: Patrimônio de hoje
`GET /api/v1/net-worth` MUST devolver `current` com `date` (hoje, em São Paulo), `accountsCents`, `investmentsCents`, `openBillsCents` (positivo) e `netWorthCents`. `accountsCents` MUST ser o saldo total de Contas (corrente e poupança não ocultas, de bancos ativos), `investmentsCents` MUST ser a soma das posições dos investimentos de bancos ativos **e de todas as posições manuais**, `openBillsCents` MUST ser a dívida nos cartões, ou seja, a soma do limite usado dos cartões não ocultos de bancos ativos, com as parcelas que ainda vão cair, e `netWorthCents` MUST ser `accountsCents + investmentsCents − openBillsCents`. A conta "Dinheiro" MUST ficar de fora.

#### Scenario: Soma dos bancos e corretoras
- **WHEN** as contas somam R$ 5.000,00, os investimentos R$ 12.000,00 e a dívida nos cartões R$ 1.500,00
- **THEN** `netWorthCents` é `1550000`

#### Scenario: Mesmo número das outras telas
- **WHEN** a tela de Contas mostra saldo total de R$ 5.000,00 e a de Investimentos R$ 12.000,00
- **THEN** `accountsCents` é `500000` e `investmentsCents` é `1200000`

#### Scenario: Compra parcelada
- **WHEN** o único cartão tem `39204` de limite usado e `13068` na fatura atual
- **THEN** `openBillsCents` é `39204`

#### Scenario: Posição manual entra
- **WHEN** os investimentos do Open Finance somam R$ 12.000,00 e há uma posição manual de R$ 25.000,00
- **THEN** `investmentsCents` é `3700000`

#### Scenario: Conta oculta
- **WHEN** uma conta corrente está marcada como "Ocultar dos totais"
- **THEN** o saldo dela não entra no patrimônio

#### Scenario: Banco arquivado
- **WHEN** um banco com R$ 3.000,00 em conta e R$ 2.000,00 em investimentos está arquivado
- **THEN** nenhum desses valores entra em `current`

#### Scenario: Banco arquivado e posição manual
- **WHEN** um banco é arquivado e há uma posição manual de R$ 25.000,00
- **THEN** a posição manual continua em `investmentsCents`

#### Scenario: Patrimônio negativo
- **WHEN** a dívida nos cartões passa da soma de contas e investimentos
- **THEN** `netWorthCents` é negativo

### Requirement: Cartão de patrimônio
O topo da tela Investimentos MUST mostrar o cartão "Patrimônio" com o total, a variação no mês (ícone e texto, só quando houver), as linhas "Contas", "Investimentos" e "Dívida nos cartões" (com `−`) e o gráfico de área mês a mês, com controle "6 meses" / "12 meses" (padrão 12). O gráfico MUST ser desenhado só com 2 ou mais pontos; com menos, o cartão MUST dizer desde quando há histórico. MUST trazer a nota da fórmula, que diz que a dívida nos cartões inclui as parcelas que ainda vão cair, um resumo em texto para leitor de tela, os estados carregando e erro (sem derrubar o resto da tela) e respeitar "Ocultar valores". MUST funcionar de 320 px a 1440 px nos dois temas sem rolagem horizontal. O valor só MUST ficar vermelho quando o patrimônio for negativo.

#### Scenario: Histórico curto
- **WHEN** só existe o ponto do mês atual e a primeira foto é de 04/11
- **THEN** o cartão mostra o total, as partes e "O histórico começa em 04/11", sem gráfico

#### Scenario: Gráfico
- **WHEN** há pontos de três meses
- **THEN** o gráfico de área é desenhado, com tooltip do mês e do patrimônio

#### Scenario: Trocar o período
- **WHEN** o usuário escolhe "6 meses"
- **THEN** o cartão pede e mostra só os últimos 6 meses

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** o total, as partes e o eixo vertical do gráfico não mostram valores

#### Scenario: Erro isolado
- **WHEN** a API de patrimônio falha e a de investimentos responde
- **THEN** o cartão mostra "Tentar de novo" e a lista de investimentos continua na tela

#### Scenario: Celular estreito
- **WHEN** a largura é 320 px e o patrimônio é "R$ 1.234.567,89"
- **THEN** o valor não é cortado e não há rolagem horizontal
