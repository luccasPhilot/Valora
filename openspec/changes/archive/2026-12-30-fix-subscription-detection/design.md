## Context

`findActiveSubscriptions` (`backend/src/modules/alerts/detectors/subscriptions.ts`) é a única definição de assinatura, usada pelo alerta e por "Cobranças recorrentes". Ela agrupa por valor e descrição normalizada e percorre cada grupo em ordem de data; qualquer intervalo fora de 25 a 35 dias recomeça a sequência.

Um protótipo da regra abaixo rodou sobre o dump de produção de 29/12/2026, em cinco datas:

| Data simulada | Regra nova | Observação |
|---|---|---|
| 15/04 | 3 | |
| 20/06 | 4 | |
| 20/08 | 5 | |
| 15/10 | 6 | a regra atual achava 4 |
| 29/12 | 6 | a regra atual acha 0 |

Todas são assinaturas ou mensalidades de verdade. Nenhum posto, mercado ou Pix para pessoa apareceu.

## Goals / Non-Goals

**Goals:**
- Reconhecer a mesma assinatura em cartões e com descrições diferentes.
- Não trazer gasto do dia a dia.
- Manter uma regra só para o alerta e a tela.

**Non-Goals:**
- Cadastro de estabelecimentos ou comparação aproximada de textos.
- Mudar a API ou a estrutura do cartão.

## Decisions

### 1. Nome do estabelecimento

Uma função pura, `merchantKey`, recebe a descrição normalizada:

1. separa em palavras por espaço e `*`;
2. tira de cada palavra o que não é letra nem número (`APPLE.COM/BILL` vira `APPLECOMBILL`);
3. devolve a primeira palavra que começa com quatro letras e não está na lista de palavras genéricas;
4. sem nenhuma, devolve a descrição inteira.

As quatro letras descartam os prefixos de intermediário (`DM`, `DL`, `EBN`, `PG`). A lista genérica cobre os longos e os termos de extrato: `ENVIADO`, `RECEBIDO`, `PAGAMENTO`, `COMPRA`, `DEBITO`, `CREDITO`, `CARTAO`, `BOLETO`, `PAYPAL`, `EBANX`, `MERCADOPAGO` e `PAGSEGURO`.

O nome sozinho não basta para dizer que é assinatura: ele só permite comparar, e ainda são exigidos o valor e o intervalo.

Alternativas: tirar a cidade do fim da descrição exigiria uma lista de cidades e não resolveria os intermediários; comparar textos por semelhança é menos previsível.

### 2. O que entra

Continua valendo: saída postada do Open Finance, de R$ 5,00 ou mais, sem parcela e fora de categoria `transfer`. Muda:

- categoria `transport` fica de fora;
- categoria do Pluggy iniciada por "Transfer" fica de fora, **exceto** se a categoria do Valora for `subscriptions`.

As duas categorias são reconhecidas pela `seed_key`, que não muda quando o usuário troca o nome.

Alternativa: aceitar qualquer categoria de despesa escolhida pelo usuário. No teste, um Pix mensal para uma pessoa virou assinatura, o que a spec atual proíbe.

A regra de cobrança duplicada continua com o filtro que tem hoje.

### 3. Como as cobranças se ligam

Duas cobranças podem ser consecutivas quando têm o mesmo estabelecimento, de 25 a 35 dias entre elas e o valor:

- idêntico; ou
- com diferença de até 10% da anterior, se **as duas** estão em `subscriptions`. A conta é feita em centavos inteiros (`diferença × 10 <= valor anterior`).

A ligação é feita em duas etapas. Na primeira, entre todos os pares possíveis, vale esta ordem, e cada cobrança tem no máximo uma anterior e uma seguinte:

1. mais palavras em comum na descrição;
2. menor diferença de valor;
3. datas mais antigas e, por fim, id, para o resultado ser sempre o mesmo.

Isso separa duas assinaturas do mesmo estabelecimento, no mesmo dia e valor, pelo resto da descrição. Uma cobrança a mais igual às outras sobra sozinha.

A segunda etapa olha só as cobranças que não formaram uma assinatura ativa e monta a sequência **mais longa** possível, com a semelhança como desempate. Ela cobre a cobrança a mais que já vem com o valor ou a descrição do mês seguinte: na primeira etapa, essa cobrança parte a assinatura em dois pedaços curtos (D5).

Assinatura ativa é a sequência com 3 ou mais cobranças e a última com até 45 dias. O valor mostrado é o da última.

Alternativas testadas em históricos simulados:

| Ligação | Assinatura some com cobrança extra (15 mil) | Mistura duas do mesmo lugar (6 mil) |
|---|---|---|
| Só por semelhança | 484 | 0 |
| Só a mais longa | 1 | 3.000 |
| Duas etapas | 1 | 0 |

"Só a mais longa" falha quando uma das duas já foi cobrada no mês e a outra não: a sequência maior passa de uma para a outra. Ligar por data à sequência aberta mais próxima também misturou as duas nos dados reais.

### 4. Um alerta por estabelecimento

A chave passa de `subscription_detected:<valor>:<descrição>` para `subscription_detected:<estabelecimento>`. Com o valor ou a descrição na chave, a assinatura já dispensada voltaria a cada troca de cartão ou de preço.

O custo é que uma segunda assinatura do mesmo estabelecimento não gera alerta próprio. Ela aparece em "Cobranças recorrentes".

Quando há duas no mesmo estabelecimento, o detector devolve uma situação só, a da cobrança mais recente.

### 5. Conversão dos alertas existentes

Uma migration calcula a chave nova a partir da descrição guardada na antiga, com os mesmos passos da decisão 1 em SQL. Se dois alertas ainda abertos ficam com a mesma chave, permanece o dispensado (ou, sem nenhum, o mais antigo) e os outros recebem `resolved_at`, por causa do índice único parcial.

Um teste de integração compara a chave gerada pelo SQL com a de `merchantKey` para as mesmas descrições.

Alternativa: não converter. Os alertas dispensados voltariam todos na primeira sincronização.

### 6. Bancos arquivados

`AlertChargesRepository.findOutflowsSince` passa a usar `accountIsOfActiveConnection`, o critério que o resto do app já usa. Vale para os dois detectores e para a tela.

### 7. Tela

Só o texto da nota muda: "Mostra as cobranças de hoje, não as do mês escolhido. Se o preço mudar, a cobrança pode sumir até completar três meses no novo valor." A chave do React deixa de ser descrição e valor, porque duas assinaturas podem coincidir nos dois.

## Risks / Trade-offs

- [Dois estabelecimentos com a mesma primeira palavra, como "ACADEMIA"] → Só se ligam com o mesmo valor e intervalo mensal, e a ordem prefere a descrição mais parecida.
- [Alerta novo de um estabelecimento com a mesma primeira palavra de outro já avisado não nasce] → A cobrança aparece na tela. Aceito para não repetir alertas.
- [Compra comum de valor igual três meses seguidos, fora de "Transporte"] → Já pode acontecer hoje, e continua raro.
- [Seguro ou tag de pedágio mensal em "Transporte" não aparece] → Aceito. Trocar a categoria para "Assinaturas" resolve.
- [Com uma cobrança a mais, `chargesCount` pode sair menor que o real] → A assinatura e o valor continuam na tela; só a quantidade muda.
- [Assinatura que atrasa e passa de 35 dias recomeça] → Regra que já existe.
- [Intermediário novo com quatro letras ou mais] → Entra na lista genérica quando aparecer.

## Migration Plan

1. Aplicar a migration numa cópia do dump de 29/12/2026 e conferir as chaves e os alertas dispensados.
2. Rodar a avaliação nessa cópia: seis cobranças na tela e alertas novos só para os dois estabelecimentos que nunca tiveram um.
3. `deploy.sh`, que faz o backup antes.

**Voltar versão:** a versão anterior não reconhece as chaves novas e pode repetir alertas de assinatura. Nenhum outro dado é afetado.

## Open Questions

Nenhuma.
