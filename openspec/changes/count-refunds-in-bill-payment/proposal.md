## Why

Uma fatura só conta como paga quando os pagamentos chegam ao total dela. Quando a loja devolve parte do dinheiro no cartão depois do fechamento, o usuário paga só a diferença, e o Valora deixa a fatura como vencida para sempre.

Aconteceu com a fatura de agosto de 2026 do GOLD: total de R$ 1.508,93, pagamento de R$ 1.453,45 em 18/08 e um estorno de R$ 55,48 em 13/08, exatamente a diferença. A tela Parcelamentos mostra o efeito: a compra de 23/06, com as 3 parcelas já cobradas, continua "Em andamento", com R$ 80,28 a pagar e ocupando limite.

## What Changes

- **Fatura quitada com estorno.** Quando falta pagar uma parte da fatura e os estornos recebidos no cartão, do dia seguinte ao fechamento até o último pagamento do ciclo, somam exatamente essa parte, a fatura conta como paga.
- **Só com pagamento e valor exato.** Sem nenhum pagamento no extrato do cartão, ou com diferença de um centavo que seja, nada muda: na dúvida, a fatura continua em aberto. É o mesmo cuidado que a regra do débito na conta já tem.
- **O cálculo continua na leitura.** Nenhum dado gravado muda, e a correção vale também para as faturas antigas.

Itens cobertos:
- `docs/07-roadmap.md`, Fase 2: **Faturas do cartão** e **Parcelamentos** (já marcados como feitos). A change corrige a situação "paga" que os dois usam. Nenhum item novo.

A change não contraria nenhum documento. O item "Quando a fatura está paga" de `docs/01-produto.md` e a decisão do valor pago em `docs/03-arquitetura.md` ganham a regra nova.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `credit-card-bills`: o valor pago passa a considerar os estornos que completam o pagamento da fatura.

`installment-purchases` e `end-of-month-projection` usam a situação da fatura e se corrigem sozinhas, sem mudar os requisitos delas.

## Impact

- **Backend:** `bill-payments.ts` (regra pura nova), `credit-card-bills.repository.ts` (leitura dos estornos) e `credit-card-bills.service.ts` (junta as duas).
- **API:** o formato não muda. `paidCents` e `status` de `GET /api/v1/credit-card-bills` mudam só nas faturas quitadas com estorno. Mudam junto a projeção do mês e as três rotas de `installment-purchases`.
- **Frontend e banco:** nada muda. Sem migration.
- **Docs:** `01-produto.md` e `03-arquitetura.md`.

## Fora do escopo

- **Compra parcelada cancelada ou estornada:** o estorno não apaga as parcelas previstas.
- **Mostrar o estorno na tela de Faturas:** a fatura só passa a "Paga".
- **Débito na conta do mesmo banco com valor menor que o total:** essa regra continua pedindo o valor exato do total. A fatura fica paga quando o pagamento aparecer no extrato do cartão.
- **Receita e despesa:** o estorno continua reduzindo a despesa, como hoje.
- Itens da seção "Fora do escopo" de `docs/01-produto.md`: nenhum é tocado. O Valora continua só lendo.
