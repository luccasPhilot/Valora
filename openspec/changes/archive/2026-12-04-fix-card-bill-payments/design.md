## Context

`PluggyClient` calcula `paid_cents` só pela soma de `bill.payments[]`. Nem todo conector preenche essa lista: em produção, um cartão recebe a fatura com `payments: []` mesmo depois de paga. O pagamento chega como transação de entrada no próprio cartão, já categorizada em "Pagamento de fatura" pelo mapa de categorias do Pluggy, às vezes ainda como pendente.

Com `paid_cents` zerado, `billStatus` devolve `overdue`, `selectBills` escolhe essa fatura como a atual e `fallbackCurrentBill` (a fatura em aberto, tirada do saldo do cartão) nunca é usada. A projeção e o Início consomem o mesmo `CreditCardBillsService`.

A regra foi simulada por consulta na cópia do banco de produção: só a fatura com o defeito muda de situação; as dos cartões que informam `payments` ficam iguais.

## Goals / Non-Goals

**Goals:**
- Fatura paga aparece como paga mesmo quando o conector não informa o pagamento.
- Um só lugar calcula o valor pago, e Faturas, Planejamento e Início herdam a correção.
- Corrigir também o que já está gravado, sem migração nem ressincronização.

**Non-Goals:**
- Marcar fatura como paga à mão, inferir pelo saldo ou pelo débito na conta corrente.
- Mudar a sincronização, o contrato da API ou o frontend.

## Decisions

**1. A fonte é o extrato do próprio cartão.** Entrada positiva no cartão, na categoria de `seed_key` `credit_card_payment`.
- Débito na conta corrente: não diz qual cartão foi pago, e com mais de um cartão no mesmo banco viraria adivinhação.
- Saldo ou limite do cartão: não separa o que é fatura paga do que é fatura aberta.
- Texto da descrição: muda de banco para banco. A categoria já resolve isso, e você pode corrigi-la em Transações quando o Pluggy errar.
- Botão "marcar como paga": exigiria lembrar todo mês, e coluna nova.

**2. Vale o maior, não a soma.** `max(paid_cents, soma do extrato)`. Quem informa `payments` costuma mandar o mesmo pagamento no extrato; somar contaria em dobro. O maior nunca reduz o que o Pluggy informou.

**3. Ciclo pelo fechamento.** `(fechamento da fatura, próximo fechamento posterior]`. Um pagamento feito até o fechamento já está abatido no total daquela fatura ou pertence à anterior. Um pagamento atrasado, feito depois do fechamento seguinte, conta para a fatura seguinte, cujo total já carrega o saldo não pago. Sem data de fechamento não há ciclo confiável, e a fatura fica só com o valor do Pluggy; todas as faturas gravadas hoje têm fechamento.

**4. Cálculo na leitura.** Uma função pura (`bill-payments.ts`, no módulo `credit-card-bills`) recebe faturas e pagamentos e devolve as faturas com o `paidCents` efetivo, antes de `selectBills`. O repository ganha uma consulta única para todos os cartões (sem N+1), filtrando cartão, valor positivo, categoria e data posterior ao fechamento mais antigo.
- Gravar em `paid_cents` na sincronização misturaria dado do Pluggy com dado derivado, e recategorizar uma transação não surtiria efeito até a próxima sincronização.

## Risks / Trade-offs

- [O Pluggy não categoriza o pagamento como "Pagamento de fatura"] → a fatura segue atrasada, como hoje; trocar a categoria da transação resolve na hora.
- [O mesmo pagamento em duas linhas, como pendente e lançada ou manual e Open Finance] → a soma infla e um pagamento parcial poderia parecer total. Aceito: só afeta quem paga em parte, e some quando a linha repetida sai.
- [Entrada comum categorizada por engano como pagamento] → conta como pago; corrigir a categoria desfaz.
- [Pagamento devolvido ou estornado por um lançamento negativo no cartão] → só as entradas são somadas, então a fatura continuaria como paga. Aceito por ora: não há exemplo de como o Open Finance manda esse caso, e trocar a categoria da entrada original em Transações desfaz.
- [O pagamento demora a chegar pelo Open Finance] → a fatura aparece atrasada até ele chegar, como hoje.

## Migration Plan

Sem migração. O deploy normal (`infra/scripts/deploy.sh`) já aplica; voltar a versão desfaz, porque nada gravado muda.
