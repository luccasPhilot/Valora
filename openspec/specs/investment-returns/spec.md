# investment-returns Specification

## Purpose
Quanto os investimentos rendem: taxa ao ano de cada posição e da carteira, pelo contrato e pelos índices de hoje, rendimento desde a aplicação e rentabilidade de 12 meses dos fundos, com a parte da carteira que cada número cobre.
## Requirements
### Requirement: Taxa ao ano de cada posição
O sistema MUST calcular a taxa ao ano de uma posição a partir da taxa contratada (a que o banco informa ou, na posição manual, a que o usuário digitou) e dos índices guardados, antes do imposto de renda:

- `p`% do CDI ou da Selic, mais `f`% fixo: `(1 + taxa diária × p)^252 × (1 + f) − 1`;
- `p`% do IPCA, mais `f`% fixo: `(1 + IPCA de 12 meses × p) × (1 + f) − 1`;
- só taxa fixa: a própria taxa.

Posição sem taxa contratada, com vencimento anterior a hoje, com outro indexador (IGP-M, dólar, euro) ou cujo índice ainda não foi guardado MUST ter taxa ao ano nula. O sistema MUST NOT obter a taxa ao ano anualizando o ganho desde a compra.

#### Scenario: CDB de 110% do CDI
- **WHEN** a posição rende 110% do CDI e o CDI diário é `0.050788`
- **THEN** a taxa ao ano é 15,11%

#### Scenario: CDI mais taxa fixa
- **WHEN** a posição rende 100% do CDI mais 5% ao ano e o CDI diário é `0.050788`
- **THEN** a taxa ao ano é 19,33%

#### Scenario: Tesouro IPCA+
- **WHEN** a posição rende IPCA mais 7,45% e o IPCA de 12 meses é 4,82%
- **THEN** a taxa ao ano é 12,63%

#### Scenario: Prefixado
- **WHEN** a posição tem só a taxa fixa de 12,5%
- **THEN** a taxa ao ano é 12,5%

#### Scenario: Posição manual com taxa
- **WHEN** uma posição manual do tipo Fundos tem a taxa digitada de 100% do CDI mais 5% ao ano e o CDI diário é `0.050788`
- **THEN** a taxa ao ano é 19,33%, como num título do banco

#### Scenario: Vence hoje
- **WHEN** uma posição de 15% ao ano tem o vencimento de hoje
- **THEN** a taxa ao ano é 15%

#### Scenario: Já venceu
- **WHEN** uma posição de 15% ao ano venceu ontem
- **THEN** a taxa ao ano é nula

#### Scenario: Indexador sem índice
- **WHEN** a posição rende IGP-M mais 5%
- **THEN** a taxa ao ano é nula

#### Scenario: Índice ainda não guardado
- **WHEN** a posição rende 100% do CDI e nenhum CDI foi guardado
- **THEN** a taxa ao ano é nula

#### Scenario: Ganho que não combina com a data de compra
- **WHEN** um CDB de 100% do CDI diz ter sido comprado há 20 dias e tem ganho de 20%, com o CDI diário em `0.050788`
- **THEN** a taxa ao ano é 13,65%

### Requirement: Taxa ao ano da carteira
A taxa ao ano da carteira MUST ser a média das taxas ao ano das posições abertas, ponderada pelo saldo, e MUST contar todas as que têm taxa ao ano, de qualquer tipo, do Open Finance ou manuais, e só elas. A rentabilidade passada de fundos MUST ficar de fora. O resultado MUST trazer o percentual com duas casas, o equivalente em "% do CDI" (calculado na taxa diária) e a cobertura: a fatia do saldo total que entrou na conta. Sem nenhuma posição com taxa ao ano, a taxa da carteira MUST ser nula.

#### Scenario: Média ponderada e cobertura
- **WHEN** há um CDB de 100% do CDI com `1000000` centavos, um CDB de 110% do CDI com `500000`, um fundo com `300000` e uma posição manual sem taxa com `200000`, e o CDI diário é `0.050788`
- **THEN** a taxa da carteira é 14,14%, equivale a 103,3% do CDI e cobre 75% da carteira

#### Scenario: Taxa digitada numa posição manual
- **WHEN** há um CDB de 100% do CDI com `1000000` centavos, um CDB de 110% do CDI com `500000`, um fundo com `300000` e uma posição manual de 18% ao ano com `200000`, e o CDI diário é `0.050788`
- **THEN** a taxa da carteira é 14,59%, equivale a 106,5% do CDI e cobre 85% da carteira

#### Scenario: Um título só
- **WHEN** a única posição com taxa rende 110% do CDI
- **THEN** a carteira equivale a 110% do CDI

#### Scenario: Fundo com rentabilidade alta
- **WHEN** um fundo rendeu 60% em 12 meses
- **THEN** a taxa da carteira não muda por causa dele

#### Scenario: Nenhuma taxa calculável
- **WHEN** a carteira só tem fundos e posições manuais sem taxa
- **THEN** a taxa da carteira é nula

#### Scenario: CDI ainda não guardado
- **WHEN** a carteira só tem um prefixado e nenhum CDI foi guardado
- **THEN** a taxa da carteira aparece e o equivalente em "% do CDI" é nulo

### Requirement: Rendimento desde a aplicação
O rendimento de uma posição MUST ser o saldo atual (no Open Finance, já líquido de imposto; na posição manual, o valor que o usuário informou) menos o valor aplicado, em centavos, com o percentual sobre o valor aplicado em uma casa decimal. Sem valor aplicado, ou com valor aplicado zero, o rendimento MUST ser nulo. O rendimento da carteira MUST somar só as posições abertas com valor aplicado, inclusive as manuais que o tiverem, com o percentual sobre a soma dos valores aplicados e a cobertura. Sem nenhuma posição com valor aplicado, o rendimento da carteira MUST ser nulo.

#### Scenario: Ganho
- **WHEN** foram aplicados `900000` centavos e o saldo é `990000`
- **THEN** o rendimento é `90000` e 10%

#### Scenario: Perda
- **WHEN** foram aplicados `500000` centavos e o saldo é `480000`
- **THEN** o rendimento é `-20000` e -4%

#### Scenario: Banco manda valor aplicado zero
- **WHEN** o Pluggy manda `amountOriginal` igual a `0` para um CDB com saldo
- **THEN** o valor aplicado e o rendimento são nulos

#### Scenario: Carteira com cobertura parcial
- **WHEN** há uma posição com `900000` aplicados e saldo `990000`, outra com `500000` aplicados e saldo `510000`, e um fundo sem valor aplicado com saldo `500000`
- **THEN** o rendimento da carteira é `100000`, 7,1% sobre o aplicado, e cobre 75% da carteira

#### Scenario: Posição manual com valor aplicado
- **WHEN** uma posição manual tem `200000` aplicados e saldo `210000`
- **THEN** ela entra no rendimento da carteira com `10000`

### Requirement: Rentabilidade de 12 meses dos fundos
Quando o Pluggy informar a rentabilidade de 12 meses de uma posição, o sistema MUST devolvê-la com a razão entre ela e o CDI acumulado nos 12 meses até o último dia guardado, em "% do CDI" com uma casa decimal. Sem 12 meses de CDI guardados, a razão MUST ser nula. Sem o dado do Pluggy, a rentabilidade de 12 meses MUST ser nula.

#### Scenario: Fundo abaixo do CDI
- **WHEN** o fundo rendeu 12% em 12 meses e o CDI acumulado no período foi 14%
- **THEN** a posição traz 12% e 85,7% do CDI

#### Scenario: Sem CDI de 12 meses
- **WHEN** o fundo rendeu 12% e só há 3 meses de CDI guardados
- **THEN** a posição traz 12% e a razão nula

#### Scenario: Fundo sem o dado
- **WHEN** o Pluggy não manda a rentabilidade de 12 meses
- **THEN** a posição aparece na lista com a rentabilidade nula, sem erro
