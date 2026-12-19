## Why

A correção de 04/12 (`fix-card-bill-payments`) não bastou. No vencimento de dezembro, duas faturas pagas no dia continuaram como atrasadas no Planejamento, por três causas diferentes:

1. **O pagamento no extrato do cartão nem sempre vem como "Pagamento de fatura".** O Pluggy também o classifica como "Transfer - Internal" ("Transferência entre contas"), e a regra atual só aceita a primeira categoria.
2. **O conector anexa o pagamento da fatura anterior à fatura nova.** O Valora o abate da fatura errada e mostra um resto que não existe em banco nenhum: total da fatura nova menos o valor pago no mês anterior.
3. **O pagamento aparece na conta corrente antes de aparecer no cartão.** Até o cartão atualizar, a fatura paga fica atrasada.

Além disso, o Planejamento mostra a fatura atrasada com a data de hoje no lugar do vencimento, e a data anda um dia a cada dia.

Cobre os itens **Faturas do cartão** e projeção do mês de [docs/07-roadmap.md](../../../docs/07-roadmap.md) (já concluídos; esta change corrige defeitos deles).

## What Changes

- Pagamento no extrato do cartão passa a ser uma entrada na categoria **Pagamento de fatura** ou **Transferência entre contas**.
- Na sincronização, um pagamento informado na fatura com data **até o fechamento dela** deixa de contar em `paid_cents`: ele é da fatura anterior.
- Uma saída na categoria "Pagamento de fatura" em conta do **mesmo banco**, de valor **exatamente igual** ao total da fatura e dentro do ciclo dela, quita a fatura. Se a mesma saída servir para faturas de mais de um cartão, não conta para nenhuma.
- Cada lançamento da projeção ganha `dueDate`, a data original. A tela mostra essa data nos atrasados, com o selo "Atrasada". A conta do saldo continua aplicando o atrasado em hoje.

**Contraria uma decisão registrada:** `docs/03-arquitetura.md` e a change de 04/12 descartaram o débito na conta corrente porque ele não diz qual cartão foi pago. A proposta o aceita só com mesmo banco, valor exato, ciclo e sem ambiguidade. O documento é atualizado nesta change.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `credit-card-bills`: categorias aceitas no extrato do cartão, data do pagamento informado e débito na conta do mesmo banco.
- `month-projection`: lançamentos atrasados trazem e mostram a data original.

## Impact

- **Backend:** módulos `credit-card-bills`, `sync` (`PluggyClient` e schema da fatura) e `projection`.
- **API:** `GET /api/v1/projection` ganha `events[].dueDate`. `GET /api/v1/credit-card-bills` não muda de formato.
- **Frontend:** schema da projeção e lista de lançamentos do Planejamento.
- **Banco:** sem tabela, coluna ou migração. O `paid_cents` errado se corrige na sincronização seguinte.
- **Dependências:** nenhuma nova.

## Fora do escopo

- Botão para marcar fatura como paga à mão.
- Reconhecer pela conta corrente pagamento parcial, de valor diferente ou feito por outro banco.
- Recategorizar as transações existentes ou mudar o mapa de categorias do Pluggy.
- Corrigir o saldo do cartão que o banco manda.
- Pagar fatura: o Valora é só leitura ([docs/01-produto.md](../../../docs/01-produto.md), "Fora do escopo").
