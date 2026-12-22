# installment-purchases Specification

## Purpose
Compras parceladas no cartão: juntar as parcelas de cada compra, ligar cada uma à fatura do ciclo, saber o que já foi pago e o que falta, e a tela Parcelamentos.
## Requirements
### Requirement: Compras parceladas a partir das parcelas
O sistema MUST juntar numa compra parcelada as transações de saída (`amount_cents` negativo) com `installment_total` maior que 1 que sejam do mesmo cartão, tenham a mesma `purchase_date`, a mesma `description_normalized` e o mesmo `installment_total`. Transação sem `purchase_date` MUST entrar na compra do mesmo cartão com a mesma descrição normalizada e o mesmo total de parcelas, como a projeção fazia antes. O valor da parcela MUST ficar fora da chave. Estornos (valor positivo), transações com `installment_total` nulo ou 1 e transações manuais MUST NOT formar compras. Só cartões não ocultos de bancos ativos MUST entrar.

#### Scenario: Três parcelas da mesma compra
- **WHEN** o cartão GOLD tem as parcelas 1, 2 e 3 de 3 de "MP EAYZBASIC", todas com `purchase_date` 2026-09-01, de `-6000`, `-5998` e `-5998`
- **THEN** existe uma única compra, com as três parcelas

#### Scenario: Duas compras iguais em dias diferentes
- **WHEN** o cartão tem a parcela 1 de 3 de "LOJA X" com `purchase_date` 2026-05-02 e a parcela 1 de 3 de "LOJA X" com `purchase_date` 2026-05-20
- **THEN** são duas compras

#### Scenario: Mesma descrição em caixa diferente
- **WHEN** as parcelas 1 e 2 chegam como "SHEIN 50.018.862 BRU" e a parcela 3 como "shein 50.018.862 bru", todas com `purchase_date` 2026-06-23
- **THEN** as três são da mesma compra

#### Scenario: Cartão oculto
- **WHEN** o cartão da compra está marcado como "Ocultar dos totais"
- **THEN** a compra não aparece em nenhuma resposta de `installment-purchases`

### Requirement: Uma parcela por número
Numa compra, cada número de parcela MUST aparecer uma vez só. Se houver mais de uma transação com o mesmo número, MUST valer a postada e, entre duas do mesmo status, a de data mais recente.

#### Scenario: Pendente e postada da mesma parcela
- **WHEN** a compra tem a parcela 1 de 3 pendente e a parcela 1 de 3 postada, com ids diferentes
- **THEN** a compra tem uma parcela 1, a postada

### Requirement: Fatura de cada parcela
Cada parcela MUST pertencer à fatura do ciclo em que foi lançada: a fatura do mesmo cartão com o menor `closing_date` igual ou posterior à data da parcela. O mês da parcela é o mês do `due_date` dessa fatura. Quando nenhuma fatura gravada cobrir a data, o fechamento e o vencimento MUST ser estimados repetindo, mês a mês, o dia do último fechamento e o dia do último vencimento conhecidos do cartão (no último dia do mês, em meses mais curtos), e a parcela MUST ficar marcada como estimada. Um cartão sem nenhuma fatura com fechamento gravada MUST usar o mês da data da parcela, também marcado como estimado. O `billForecastDate` do Pluggy MUST NOT ser usado.

#### Scenario: Compra depois do fechamento
- **WHEN** o cartão fecha no dia 11 e vence no dia 18, e a parcela 1 de 3 é de 17/12/2026
- **THEN** a parcela 1 é da fatura que vence em janeiro de 2027

#### Scenario: Compra antes do fechamento
- **WHEN** a fatura fecha em 11/12/2026 e vence em 18/12/2026, e a parcela é de 02/12/2026
- **THEN** a parcela é da fatura de dezembro de 2026

#### Scenario: Compra no dia do fechamento
- **WHEN** a fatura fecha em 11/12/2026 e a parcela é de 11/12/2026
- **THEN** a parcela é da fatura que fecha em 11/12/2026

#### Scenario: Fatura ainda não gravada
- **WHEN** a última fatura gravada fechou em 11/12/2026 e venceu em 18/12/2026, e uma parcela é de 17/01/2027
- **THEN** a parcela é da fatura estimada que fecha em 11/02/2027 e vence em 18/02/2027, marcada como estimada

#### Scenario: Cartão sem faturas
- **WHEN** o cartão não tem nenhuma fatura com fechamento gravada e a parcela é de 17/12/2026
- **THEN** a parcela fica em dezembro de 2026, marcada como estimada

### Requirement: Parcelas previstas e anteriores ao histórico
A compra MUST ter todas as parcelas, de 1 até `installment_total`. As que ainda não chegaram MUST ser previstas a partir da parcela recebida de maior número, uma por mês, no mesmo dia do mês (ou no último dia, em meses mais curtos), com o valor dela. As parcelas de número menor que a menor recebida (anteriores ao histórico do Valora) MUST ser contadas com o valor da menor recebida e MUST NOT ter mês. Cada parcela MUST ter uma situação: `received` (veio do banco), `projected` (prevista) ou `before_history`.

#### Scenario: Primeira de três
- **WHEN** a única parcela recebida é a 1 de 3, de `-13068`, em 17/12/2026, e o cartão fecha no dia 11 e vence no dia 18
- **THEN** as parcelas 2 e 3 são previstas em 17/01/2027 e 17/02/2027, de `13068` cada, nas faturas de fevereiro e março de 2027

#### Scenario: Compra que começou antes do histórico
- **WHEN** as parcelas recebidas são a 3, 4, 5 e 6 de 6, de `-9908`
- **THEN** a compra tem as parcelas 1 e 2 como `before_history`, de `9908` cada, e o total da compra é `59448`

### Requirement: Parcela paga
Uma parcela MUST contar como paga quando a fatura dela estiver gravada e com situação `paid`, pela regra de valor pago de `credit-card-bills`. Quando a fatura não estiver gravada, MUST contar como paga se o vencimento estimado já tiver passado. Parcela `before_history` MUST contar como paga. A data de hoje MUST ser a de São Paulo.

#### Scenario: Fatura ainda aberta
- **WHEN** a parcela 1 de 3 está na fatura que vence em 18/01/2027 e hoje é 21/12/2026
- **THEN** a parcela não está paga

#### Scenario: Fatura paga
- **WHEN** a parcela está numa fatura gravada com situação `paid`
- **THEN** a parcela está paga

#### Scenario: Fatura vencida sem pagamento
- **WHEN** a parcela está numa fatura gravada com situação `overdue`
- **THEN** a parcela não está paga

### Requirement: Totais da compra
Cada compra MUST trazer, em centavos positivos: o valor da parcela (o da parcela recebida de maior número), o total (soma de todas as parcelas), o pago (soma das parcelas pagas) e o que falta (total menos pago). Também MUST trazer o número de parcelas pagas, o total de parcelas, o número da parcela atual (a recebida de maior número), a data da compra (a `purchase_date` ou, sem ela, a data da parcela 1 estimada voltando um mês por parcela) e o mês da última parcela. A compra MUST estar `active` enquanto alguma parcela não estiver paga e `finished` quando todas estiverem.

#### Scenario: Compra de 3 × R$ 130,68 recém-feita
- **WHEN** a compra tem a parcela 1 de 3 de `-13068`, na fatura de janeiro de 2027, ainda não paga
- **THEN** o total é `39204`, o pago é `0`, falta `39204`, as parcelas pagas são `0` de `3`, a parcela atual é `1`, a última parcela é em março de 2027 e a compra está `active`

#### Scenario: Centavos diferentes
- **WHEN** as parcelas recebidas são de `-6000`, `-5998` e `-5998`, todas pagas
- **THEN** o total é `17996`, falta `0` e a compra está `finished`

#### Scenario: Todas recebidas, última fatura aberta
- **WHEN** as três parcelas chegaram e só a fatura da parcela 3 não está paga
- **THEN** a compra continua `active` e o que falta é o valor da parcela 3

### Requirement: Lista de compras parceladas
`GET /api/v1/installment-purchases` MUST listar as compras com o filtro `status` (`active`, o padrão, ou `finished`) e o filtro opcional `accountId` (um cartão), paginadas com `page` e `limit` (padrão 30, máximo 100) e `pagination.total`. As em andamento MUST vir da compra mais recente para a mais antiga; as quitadas, da última parcela mais recente para a mais antiga. Cada item MUST trazer o id da compra, a descrição, o cartão (id, nome, últimos dígitos e `brandId`), `merchantBrandId`, a categoria da parcela atual e os campos de "Totais da compra". Os parâmetros MUST ser validados com Zod, e um `accountId` que não seja de cartão MUST responder 400 com `code: "VALIDATION_ERROR"`. O `raw` MUST NOT ser exposto.

#### Scenario: Só as em andamento
- **WHEN** existem 2 compras em andamento e 6 quitadas, e a lista é pedida sem filtros
- **THEN** a resposta traz as 2 em andamento e `pagination.total` é 2

#### Scenario: Filtro por cartão
- **WHEN** a lista é pedida com o `accountId` do cartão GOLD
- **THEN** só aparecem compras do cartão GOLD

#### Scenario: Conta que não é cartão
- **WHEN** a lista é pedida com o `accountId` de uma conta corrente
- **THEN** a resposta é 400 com `code: "VALIDATION_ERROR"`

### Requirement: Detalhe da compra parcelada
O id da compra MUST ser o id da transação da menor parcela recebida dela. `GET /api/v1/installment-purchases/:id` MUST aceitar o id de qualquer transação da compra e devolver a compra com os campos da lista e a lista completa de parcelas, em ordem de número. Cada parcela MUST trazer: o número, o valor, a situação (`received`, `projected` ou `before_history`), se está paga, o mês da fatura (nulo em `before_history`), se o mês é estimado, a data (nula em `before_history`) e o id da transação (só em `received`). Um id que não seja de parcela de uma compra MUST responder 404 com `code: "NOT_FOUND"`.

#### Scenario: Pedido pelo id da parcela 2
- **WHEN** o detalhe é pedido com o id da transação da parcela 2 de uma compra
- **THEN** a resposta traz a compra inteira, com `id` igual ao id da transação da parcela 1

#### Scenario: Transação à vista
- **WHEN** o detalhe é pedido com o id de uma transação sem parcelas
- **THEN** a resposta é 404 com `code: "NOT_FOUND"`

### Requirement: Compromisso futuro e limite ocupado
`GET /api/v1/installment-purchases/summary`, com o filtro opcional `accountId`, MUST devolver:
- `months`: do mês atual até 11 meses à frente, a soma das parcelas das compras em andamento (pagas ou não, recebidas ou previstas) cuja fatura vence em cada mês, sem meses zerados. Compra quitada MUST NOT entrar;
- `remainingCents`: a soma do que falta de todas as compras em andamento;
- `activeCount`: quantas compras estão em andamento, e `lastMonth`, o mês da última parcela entre elas (nulo sem compras);
- `cards`: por cartão com compra em andamento, `remainingCents`, o `creditLimitCents` da conta (nulo se o banco não informar) e o percentual do limite ocupado pelas parcelas (nulo sem limite).

#### Scenario: A compra de dezembro
- **WHEN** a única compra em andamento é a de 3 × `13068` com parcelas nas faturas de janeiro, fevereiro e março de 2027, hoje é 21/12/2026 e o limite do GOLD é `386000`
- **THEN** `months` traz `13068` em janeiro, fevereiro e março de 2027 e nada em dezembro, `remainingCents` é `39204` e o GOLD ocupa `39204` de `386000`, 10,2% do limite

#### Scenario: Sem compras em andamento
- **WHEN** nenhuma compra está em andamento
- **THEN** `months` e `cards` vêm vazios, `remainingCents` é `0` e `lastMonth` é nulo

### Requirement: Tela Parcelamentos
A tela `/parcelamentos` MUST aparecer no menu, no grupo "Planejamento", com o nome "Parcelamentos" e o ícone `layers`. A tela MUST mostrar:
- o cartão-herói "Falta pagar em parcelas", com o total que falta, e o contexto "em N compras · última parcela em <mês de ano>";
- "Comprometido por mês": as somas de `months` numa lista de barras horizontais numa cor só (`primary`), com o mês da fatura e o valor;
- "Limite ocupado por parcelas": uma linha por cartão, com nome e final, o valor que falta e "X% do limite", ou só o valor quando o banco não informar o limite;
- o filtro "Cartão" (Todos ou um cartão), guardado no endereço (`?cartao=<id>`);
- a lista "Em andamento": uma linha por compra, com o logo do estabelecimento ou o ícone da categoria, a descrição, o selo "1 de 3", "Cartão · comprada em dd/mm/aaaa", o valor da parcela, uma barra de progresso das parcelas pagas (`primary`), "Pago R$ X · Falta R$ Y" e "Última parcela na fatura de <mês de ano>". Tocar na linha abre o detalhe da compra. Ela mostra as 5 primeiras e "Mostrar mais N";
- a seção recolhida "Quitadas (N)", com a mesma linha e paginação.

As barras e o progresso MUST NOT usar a cor do status de orçamento nem vermelho. A tela MUST ter os estados carregando (skeleton), vazio e erro, funcionar de 320 px a 1440 px nos dois temas sem rolagem horizontal e respeitar "Ocultar valores". O título da aba MUST ser "Parcelamentos | Valora".

#### Scenario: Compra recém-feita
- **WHEN** a única compra em andamento é a de 3 × R$ 130,68, comprada em 17/12/2026, sem parcela paga
- **THEN** o herói mostra "R$ 392,04" com "em 1 compra · última parcela em março de 2027", e a linha da compra mostra "1 de 3", "R$ 130,68", "Pago R$ 0,00 · Falta R$ 392,04" e "Última parcela na fatura de março de 2027"

#### Scenario: Sem compras em andamento
- **WHEN** não há compra em andamento
- **THEN** a tela mostra o estado vazio "Nenhuma compra parcelada em andamento", e a seção "Quitadas" continua disponível se houver quitadas

#### Scenario: Filtro por cartão
- **WHEN** o usuário escolhe o cartão GOLD no filtro
- **THEN** o endereço passa a ter `?cartao=<id do GOLD>`, e o herói, as barras, o limite e as listas mostram só o GOLD

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** os valores viram `R$ ••••`, e o número de parcelas e as barras continuam

#### Scenario: Erro
- **WHEN** a API falha ou responde fora do formato
- **THEN** a tela mostra o estado de erro com "Tentar de novo"

### Requirement: Detalhe da compra na tela
O detalhe da compra MUST abrir num painel, `Sheet` de baixo no celular e `Dialog` a partir de 1024 px, como o detalhe da transação. Ele MUST mostrar:
- o logo ou ícone, a descrição e o total como despesa (`− R$ 392,04`, na cor normal);
- "3x de R$ 130,68 · parcela 1 de 3" e "Comprada em 17/12/2026";
- "Parcelas pagas 0 de 3", com a barra de progresso, e "Pago" e "Falta" com os valores;
- a lista "Parcelas", uma linha por parcela em ordem de número: "Parcela N", o mês da fatura ("Fatura de jan. 2027", com "estimada" quando for), o valor e a situação com ícone e texto ("Paga", "Na fatura" para recebida e não paga, "Prevista", e "Antes do histórico" no lugar do mês). A parcela atual tem fundo `secondary`. A lista é vertical em qualquer largura;
- as linhas "Categoria" e "Cartão" (nome e final).

Tocar numa parcela recebida MUST abrir o detalhe da transação dela.

#### Scenario: Compra de dezembro
- **WHEN** o usuário abre a compra de 3 × R$ 130,68 em 21/12/2026
- **THEN** o painel mostra "− R$ 392,04", "Parcelas pagas 0 de 3", "Pago R$ 0,00", "Falta R$ 392,04", a parcela 1 "Fatura de jan. 2027 · Na fatura" destacada, e as parcelas 2 e 3 como "Prevista" nas faturas de fevereiro e março de 2027

#### Scenario: Situação sem depender da cor
- **WHEN** a compra tem parcelas pagas, na fatura e previstas
- **THEN** cada situação aparece com ícone e texto próprios

#### Scenario: Compra que começou antes do histórico
- **WHEN** as parcelas 1 e 2 de 6 são `before_history`
- **THEN** elas aparecem como "Antes do histórico", sem mês, e contam em "Parcelas pagas"

### Requirement: Abrir a compra a partir da transação
No detalhe de uma transação parcelada, a linha "Parcela" ("1 de 3") MUST ser um botão "Ver compra parcelada" que abre o detalhe da compra pelo `installmentPurchaseId`. Transação sem `installmentPurchaseId` MUST mostrar a linha "Parcela" só como texto.

#### Scenario: Transação parcelada
- **WHEN** o usuário abre o detalhe da parcela 1 de 3 de "MC SURPREENDA"
- **THEN** a linha "Parcela 1 de 3" tem a ação "Ver compra parcelada", que abre o detalhe da compra

#### Scenario: Estorno parcelado
- **WHEN** a transação tem parcela mas é um estorno (valor positivo)
- **THEN** a linha "Parcela" aparece só como texto

