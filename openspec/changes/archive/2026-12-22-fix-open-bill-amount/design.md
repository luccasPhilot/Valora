## Context

O Pluggy só devolve faturas fechadas. Quando nenhuma está pendente, `fallbackCurrentBill` (`backend/src/modules/credit-card-bills/bill-selection.ts`) monta a fatura aberta com o `balance_cents` da conta, tratado desde a primeira versão como "o valor da fatura atual". Não é: nos conectores do Open Finance, o saldo do cartão é o **limite usado** ([documentação do Pluggy](https://docs.pluggy.ai/docs/accounts)).

O que os dados mostram (cópia local `valora_prod_copy` de 19/12/2026, só leitura, mais o print de 22/12):

| O que foi conferido | Resultado |
|---|---|
| Saldo igual ao valor usado do limite total, no JSON do Pluggy | 4 de 4 cartões |
| Saldo do GOLD no dia do fechamento, sem parcelas por vir | igual à fatura, 2 de 2 (`88195` e `11385`) |
| Saldo do GOLD em 19/12 | `50589` = fatura de dezembro (`11385`) + a compra de 17/12 inteira (`39204`) |
| Saldo do GOLD em 22/12, com dezembro liberado | `39204`, a compra inteira |

O segundo desvio aparece logo após o vencimento. O débito na conta chega antes do extrato do cartão, e `findBillsPaidByDebit` já marca a fatura como paga, mas o limite só é liberado depois:

| Pagamento | Débito na conta chegou | Pagamento no extrato do cartão chegou | Limite liberado |
|---|---|---|---|
| GOLD, 18/11 | 19/11 | 20/11 | 20/11 |
| ELITE, 18/11 | 20/11 | 20/11 | 25/11 |
| GOLD, 18/12 | 19/12 | depois de 19/12 | depois de 19/12 |
| ELITE, 18/12 | 19/12 | 19/12 | 19/12 |

Com a regra de hoje, a fatura atual do GOLD em 19/11 seria de R$ 881,95, já pagos na véspera. O pagamento apareceu no extrato do cartão em 13 das 14 faturas de um ano; a outra é a de 18/12, paga na véspera da cópia.

## Goals / Non-Goals

**Goals:**
- A fatura aberta vale o que vai ser cobrado nela, em qualquer dia do ciclo.
- Cada parcela aparece uma vez só na tela Faturas: na fatura atual, nas próximas ou nas futuras.
- O mesmo nome tem o mesmo valor em todas as telas.

**Non-Goals:**
- Recalcular fotos antigas ou mudar o valor do patrimônio.
- Mostrar duas faturas ao mesmo tempo (a fechada pendente e a aberta).
- Tratar compra cancelada.

## Decisions

### 1. Limite usado menos o que é de outra fatura, em todos os cartões

`fatura aberta = saldo − parcelas das faturas seguintes − última fatura paga e ainda não liberada`

É uma função pura em `bill-selection.ts`, chamada só quando não há fatura fechada pendente. Um desconto que deixe o valor negativo não é feito: nesse caso, o saldo não o inclui.

- *Alternativa: aplicar só quando saldo = limite − disponível.* Recusada: no PicPay o limite personalizado é menor que o total, e a igualdade falha mesmo com o saldo sendo o limite usado. A regra deixaria de valer justamente num cartão que precisa dela.
- *Alternativa: somar as transações do ciclo aberto.* Recusada: na fatura de novembro do GOLD elas somam R$ 720,06 contra R$ 881,95 cobrados, e o saldo bateu com a fatura.

### 2. A parcela é separada pelo mês da fatura, não pela situação

Hoje "futura" é a parcela prevista, ainda não recebida. Passa a ser a parcela de uma fatura depois da última que a resposta lista (a atual ou a mais distante das próximas).

- *Alternativa: manter "prevista" e descontar só as previstas.* Recusada: o ciclo abre no dia 12, mas a parcela vem com a data da compra no mês seguinte (17/01, por exemplo). Até ela chegar, a parcela de fevereiro ficaria fora da fatura de fevereiro, já aberta, e continuaria listada como futura. E, com uma fatura fechada pendente, a parcela recebida depois do fechamento não apareceria em lugar nenhum.

Simulado numa cópia temporária com a compra de 3 × `13068`, a regra dá `13068` nas cinco situações: 22/12; 14/01, com janeiro fechado e ainda não enviado; 15/01, com janeiro pendente; e 19/01 e 21/01, antes e depois do lançamento da parcela 2. A regra de hoje dá `39204`, `39204`, `13068`, `26136` e `26136`.

A soma descontada usa todas as parcelas seguintes. A lista da tela continua indo só até 11 meses à frente, e uma compra em 24x passa disso.

### 3. O mês da fatura aberta sai de `bill-cycle.ts`

`openBillMonth` fica ao lado de `assignBill`, que decide a fatura de cada parcela, para as duas nunca discordarem: a primeira repetição do vencimento da última fatura que ainda não passou. É o mesmo mês do vencimento estimado que a tela mostra: os dois saem de `openBillDueDate`, que repete o dia original. Assim, um vencimento no dia 31 volta ao dia 31 depois de um mês mais curto, em vez de ficar no dia 28. Sem faturas com fechamento, vale o mês atual, a convenção que `assignBill` já usa.

### 4. Fatura paga e ainda não liberada: a que só o débito na conta quitou

`findBillsByCard` já sabe quais faturas o débito marcou como pagas. Se, antes do débito, o extrato do cartão não cobria a última fatura, o que faltava é o valor ainda preso no limite. Quando o pagamento aparece no extrato do cartão, esse valor vira zero sozinho.

- *Alternativa: comparar com a foto do saldo na véspera do pagamento.* Recusada: uma fatura pequena seguida de uma compra maior esconde a queda, como em dezembro (`11385` pagos e `39204` comprados).
- *Alternativa: manter a fatura paga na tela até o limite ser liberado.* Recusada: Contas ficaria sem a fatura aberta por um ou dois dias.

### 5. Contas recebe a fatura atual do mesmo serviço

`CreditCardBillsService` passa a calcular todos os cartões de bancos ativos. `overview()` continua devolvendo só os não ocultos, e um método novo dá o que falta pagar da fatura atual por cartão. `AccountsService` usa esse método só na resposta de `/accounts`: Início, patrimônio e projeção continuam na leitura leve de hoje, sem refazer a conta das faturas várias vezes na mesma tela.

`balanceCents` do cartão continua na API, agora descrito como o limite usado. Em `AccountTotals`, a soma dos saldos dos cartões ganha um nome próprio, porque é ela que o patrimônio usa.

### 6. O patrimônio continua com a dívida inteira

A compra parcelada já é uma dívida no dia em que é feita, então o patrimônio desconta tudo. E as fotos diárias sempre guardaram o limite usado: trocar só o valor de hoje abriria um degrau no gráfico.

Muda o nome, porque "Faturas em aberto" passaria a ter dois valores no app. "Dívida nos cartões" tem quase o mesmo tamanho do nome atual e cabe na legenda, na tabela e nos 320 px. O campo `openBillsCents` da API fica: renomear mexeria em três rotas sem mudar nada na tela.

### 7. Lista simples no lugar das barras

`BillMonthBars` vira `BillMonthList`, usada nas duas telas: mês à esquerda, valor à direita, com a linha `ValueRow` do Design System. "estimada" fica embaixo do mês, para ele não ser cortado em 320 px. A barra compara meses, mas parcelas costumam ter valores iguais, e todas ficam cheias. Em Parcelamentos, a barra verde de cada compra quer dizer "pago", então a mesma barra tinha dois sentidos na mesma tela.

## Risks / Trade-offs

- **[Compra nova ainda não recebida]** O limite sobe no dia da compra, e a transação chega de 1 a 3 dias depois. Até lá, a compra parcelada aparece inteira na fatura aberta. → Corrige sozinho quando a transação chega.
- **[Compra cancelada]** As parcelas previstas continuam sendo descontadas, e a fatura aberta fica menor que o real. → A mesma limitação já existe em Parcelamentos; o desconto nunca deixa o valor negativo.
- **[Banco que demora a atualizar o saldo]** Aconteceu uma vez, com o ELITE, de 18 a 24/11. → Fora do alcance do Valora; a próxima atualização corrige.
- **[Limite liberado antes de o pagamento aparecer no extrato do cartão]** A fatura aberta ficaria menor que o real por um dia. → Não aconteceu em nenhum dos pagamentos medidos.
- **[Banco que nunca mostra o pagamento no extrato do cartão]** O desconto duraria até o próximo fechamento. → Os dois bancos em uso mostram sempre; um banco novo é conferido na primeira fatura.
- **[Compra parcelada perto do fechamento]** O dia do fechamento varia (no GOLD, 10 ou 11), e o banco lança cada parcela até 3 dias depois do dia da compra. Perto do fechamento, a parcela pode ser contada na fatura vizinha, e a fatura aberta erra em uma parcela. → Numa simulação dia a dia, com todas as compras perto do fechamento, isso aconteceu em 5% a 7% dos dias, nunca pior que a regra antiga. Nenhuma das 8 compras parceladas do GOLD teve o problema.
- **[Banco que não envia faturas]** Sem nenhum fechamento conhecido, vale o mês do calendário, e a fatura aberta pode errar em uma parcela por compra durante parte do mês. Na mesma simulação, foram 48% dos dias, e em 22 dos 5.088 a regra antiga erraria menos. → Só o PicPay está nesse caso, e esse cartão não tem transações: hoje não afeta nenhum valor.
- **[Compra à vista logo depois do fechamento]** Até o banco enviar a fatura fechada, a compra entra na fatura que acabou de fechar. → Dura pouco: as 4 últimas faturas do GOLD e do ELITE chegaram no dia seguinte ao fechamento.

## Migration Plan

Sem migration e sem mudança na sincronização: a fatura aberta é calculada na leitura. O deploy é o de sempre (`infra/scripts/deploy.sh`), antes de 01/01/2027, para a projeção de janeiro já sair certa. Voltar a versão do app desfaz a mudança, sem nada a corrigir no banco.

**Conferido em 22/12/2026**, em duas cópias temporárias da `valora_prod_copy`, já apagadas, com o código anterior e o novo sobre os mesmos dados (em centavos):

| Momento | Fatura atual do GOLD | "Faturas em aberto" em Contas |
|---|---|---|
| 19/12, compra de 17/12 ainda não recebida | `50589` → `39204` | `59680` → `48295` |
| 19/12, compra recebida e limite de dezembro ainda preso | `50589` → `13068` | `59680` → `22159` |
| 22/12, limite de dezembro liberado | `39204` → `13068` | `48295` → `22159` |
| 02/01/2027 | `39204` → `13068` | `48295` → `22159` |

- Os outros três cartões, Parcelamentos e o patrimônio são idênticos nos quatro momentos. Contas e Faturas mostram o mesmo valor em todos os cartões.
- Em 02/01, a projeção desconta `13068` e `9091` em 18/01, no lugar de `39204` e `9091`, e o saldo previsto para o fim do mês sobe `26136`.
- A `valora_prod_copy` é de 19/12. A compra de 17/12 foi inserida nas cópias e, de 22/12 em diante, também o saldo novo e a fatura de dezembro como paga.
- Se, depois do deploy, o GOLD mostrar `1683` em vez de `13068`, o banco liberou o limite antes de mostrar o pagamento no extrato do cartão, o risco descrito acima. O valor se corrige quando o pagamento aparecer.
