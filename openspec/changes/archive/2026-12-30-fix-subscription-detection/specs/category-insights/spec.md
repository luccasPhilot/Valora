## MODIFIED Requirements

### Requirement: Cobranças recorrentes
`recurring` MUST trazer `items`, `monthlyTotalCents` e `yearlyTotalCents`, com a situação de **hoje**, independente do mês pedido. Uma cobrança recorrente MUST seguir exatamente a regra do requisito "Alerta de assinatura detectada" de `alerts`, olhando os últimos 7 meses. A regra MUST ter uma única implementação, usada pelo alerta e por esta análise. Duas assinaturas ativas do mesmo estabelecimento MUST aparecer como dois itens, mesmo havendo um alerta só. Cada item MUST trazer `description` (da cobrança mais recente), `amountCents` (positivo, da cobrança mais recente), `chargesCount` e `lastChargeDate`, e MUST vir do maior valor para o menor. `monthlyTotalCents` MUST ser a soma dos valores dos itens e `yearlyTotalCents` MUST ser esse total vezes 12.

#### Scenario: Assinatura detectada
- **WHEN** há cobranças de R$ 39,90 de "STREAMING EXEMPLO" em 05/08, 04/09 e 05/10 e hoje é 10/10
- **THEN** `items` traz "STREAMING EXEMPLO" com `amountCents` `3990`, `chargesCount` `3` e `lastChargeDate` `2026-10-05`

#### Scenario: Total por mês e por ano
- **WHEN** há duas assinaturas, de R$ 39,90 e R$ 20,10
- **THEN** `monthlyTotalCents` é `6000` e `yearlyTotalCents` é `72000`

#### Scenario: Ordem
- **WHEN** há assinaturas de R$ 20,00 e R$ 55,00
- **THEN** a de R$ 55,00 vem primeiro

#### Scenario: Mesma regra do alerta
- **WHEN** uma cobrança atende à regra do alerta de assinatura detectada
- **THEN** ela aparece em `items`, mesmo com o alerta dispensado, e quando não atende, `items` não a traz

#### Scenario: Duas assinaturas do mesmo estabelecimento
- **WHEN** "ACADEMIA EXEMPLO PESSOA UM" e "ACADEMIA EXEMPLO PESSOA DOIS" cobram R$ 70,00 no mesmo dia, há 5 e há 3 meses
- **THEN** `items` traz as duas, com `chargesCount` `5` e `3`, e as duas entram no total

#### Scenario: Só uma das duas já foi cobrada no mês
- **WHEN** "ACADEMIA EXEMPLO PESSOA UM" tem 5 cobranças até 05/10 e "ACADEMIA EXEMPLO PESSOA DOIS" tem 3, até 03/11, e hoje é 10/11
- **THEN** `items` traz as duas, com `chargesCount` `5` e `3`

#### Scenario: Valor que variou
- **WHEN** uma cobrança de "Assinaturas" valeu R$ 100,00, R$ 100,00 e R$ 108,00
- **THEN** `items` a traz com `amountCents` `10800`

#### Scenario: Assinatura fora da categoria Assinaturas
- **WHEN** a cobrança recorrente está na categoria "Lazer", sempre com o mesmo valor
- **THEN** ela aparece em `items` do mesmo jeito

#### Scenario: Independe do mês pedido
- **WHEN** `month` é `2026-03` e hoje é 17/11/2026
- **THEN** `recurring` traz as cobranças ativas de hoje, as mesmas de uma requisição sem `month`

#### Scenario: Sem cobranças recorrentes
- **WHEN** nenhuma cobrança atende à regra
- **THEN** `items` é vazio e os totais são `0`

### Requirement: Cartão "Cobranças recorrentes"
O cartão MUST mostrar o total por mês e por ano de `recurring` em destaque, a quantidade de cobranças e a lista de itens (descrição, valor mensal, data da última cobrança), com uma nota que diz que ele mostra as cobranças de **hoje** e não do mês escolhido, e que uma cobrança cujo preço mudou pode sumir até completar três meses no novo valor. Quando não há cobranças, MUST mostrar "Nenhuma cobrança recorrente detectada".

#### Scenario: Totais
- **WHEN** `monthlyTotalCents` é `6000`
- **THEN** o cartão mostra "R$ 60,00 por mês" e "R$ 720,00 por ano"

#### Scenario: Mês passado escolhido
- **WHEN** o usuário escolhe um mês de meses atrás
- **THEN** o cartão continua mostrando as cobranças de hoje, com a nota dizendo isso

#### Scenario: Itens iguais
- **WHEN** dois itens têm a mesma descrição e o mesmo valor
- **THEN** o cartão mostra os dois

#### Scenario: Sem cobranças
- **WHEN** `items` é vazio
- **THEN** o cartão mostra "Nenhuma cobrança recorrente detectada"
