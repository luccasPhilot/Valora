## Why

Há conectores que devolvem a fatura sem nenhum pagamento (`payments: []`), mesmo depois de paga. Visto em produção num dos cartões: a fatura foi paga no vencimento, o pagamento aparece no extrato do cartão e no da conta, mas o Valora a mostra como atrasada. Como a última fatura vencida e não paga vira a "fatura atual", a fatura em aberto do ciclo seguinte também some das Faturas e do Planejamento, e a projeção do mês desconta um dinheiro que já saiu e deixa de descontar o que ainda vai sair. O erro se repete a cada vencimento.

Cobre o item **Faturas do cartão** da Fase 2 em [docs/07-roadmap.md](../../../../docs/07-roadmap.md) (já concluído; esta change corrige um defeito dele).

## What Changes

- O valor pago de cada fatura passa a ser **o maior** entre o que o Pluggy informa (`payments[].amount`) e a soma dos pagamentos que aparecem no extrato do próprio cartão no ciclo daquela fatura.
- Pagamento no extrato do cartão é uma entrada (valor positivo) na categoria padrão **Pagamento de fatura**, pendente ou lançada.
- O ciclo de uma fatura vai do dia seguinte ao fechamento dela até o dia do fechamento da fatura seguinte; sem fatura seguinte, não tem fim. Fatura sem data de fechamento continua valendo só o que o Pluggy informa.
- O cálculo é feito **na leitura**. `credit_card_bills.paid_cents` continua guardando o que o Pluggy mandou, sem migração e sem ressincronizar: o deploy já corrige a fatura que hoje aparece como atrasada.
- Efeitos, sem código próprio: a fatura paga sai da projeção do mês e do Início, a fatura em aberto (saldo do cartão) volta a aparecer, e a tela de Faturas mostra a situação certa.
- Atualiza [docs/01-produto.md](../../../../docs/01-produto.md), [docs/03-arquitetura.md](../../../../docs/03-arquitetura.md) e [docs/04-modelo-de-dados.md](../../../../docs/04-modelo-de-dados.md). Hoje o modelo de dados diz que o valor pago é a soma de `payments[].amount`; isso passa a valer só para a coluna, não para a situação da fatura.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `credit-card-bills`: o valor pago e a situação da fatura passam a considerar os pagamentos do extrato do cartão.

## Impact

- **Backend:** módulo `credit-card-bills` (uma consulta nova no repository, uma função pura para o cálculo e a chamada no service) e testes unitários e de integração.
- **API:** sem mudança de formato. `paidCents` e `status` de `GET /api/v1/credit-card-bills` passam a refletir o pagamento do extrato.
- **Frontend:** nenhuma mudança.
- **Banco:** sem tabela, coluna ou migração.
- **Sincronização:** nenhuma mudança.
- **Dependências:** nenhuma nova.

## Fora do escopo

- Botão para marcar fatura como paga à mão.
- Reconhecer o pagamento pelo débito na conta corrente (não diz qual cartão foi pago).
- Inferir pagamento a partir do saldo ou do limite do cartão.
- Corrigir o vencimento informado nos dados da conta ou o saldo do cartão que o banco manda.
- Melhor dia de compra, limite comprometido e outras melhorias de cartão da revisão ([docs/08](../../../../docs/08-revisao-e-proximas-fases.md)).
- Pagar fatura: o Valora é só leitura ([docs/01-produto.md](../../../../docs/01-produto.md), "Fora do escopo").
