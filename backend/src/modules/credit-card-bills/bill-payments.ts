import type { StoredBill } from './bill-selection.js';

/** Pagamento de fatura que aparece no extrato do próprio cartão: sempre uma entrada. */
export interface CardPayment {
  readonly date: string;
  readonly amountCents: number;
}

/** Estorno no cartão: entrada numa categoria de despesa. */
export type CardRefund = CardPayment;

/** Saída "Pagamento de fatura" numa conta do mesmo banco do cartão, com o valor já positivo. */
export interface AccountDebit extends CardPayment {
  readonly transactionId: string;
  /** Cartão que a saída pode ter pago: a mesma saída vem uma vez para cada cartão do banco. */
  readonly cardId: string;
}

function closingDatesOf(bills: readonly StoredBill[]): string[] {
  return bills.flatMap((bill) => (bill.closingDate === null ? [] : [bill.closingDate])).sort();
}

/** Nulo quando nenhuma fatura tem fechamento: não há ciclo em que procurar pagamentos. */
export function oldestClosingDate(bills: readonly StoredBill[]): string | null {
  return closingDatesOf(bills)[0] ?? null;
}

// O ciclo vai do dia seguinte ao fechamento até o próximo fechamento do cartão, inclusive. Um
// pagamento feito até o próprio fechamento já está abatido no total, ou é da fatura anterior.
function isInCycle(date: string, closingDate: string, closingDates: readonly string[]): boolean {
  const cycleEnd = closingDates.find((candidate) => candidate > closingDate) ?? null;
  return date > closingDate && (cycleEnd === null || date <= cycleEnd);
}

function sumCents(entries: readonly CardPayment[]): number {
  return entries.reduce((sum, entry) => sum + entry.amountCents, 0);
}

/**
 * Nem todo conector informa o pagamento na fatura. Vale o maior entre o informado e o que está no
 * extrato do cartão: quem informa costuma mandar o mesmo pagamento nos dois, e somar contaria em
 * dobro. `bills` e `payments` são de um único cartão.
 */
export function applyCardPayments<T extends StoredBill>(
  bills: readonly T[],
  payments: readonly CardPayment[],
): T[] {
  const closingDates = closingDatesOf(bills);
  return bills.map((bill) => {
    const { closingDate } = bill;
    if (closingDate === null) return bill;
    const statementCents = sumCents(
      payments.filter(({ date }) => isInCycle(date, closingDate, closingDates)),
    );
    return { ...bill, paidCents: Math.max(bill.paidCents, statementCents) };
  });
}

/** Nulo quando nenhum pagamento caiu no ciclo da fatura. */
function lastPaymentDateInCycle(
  payments: readonly CardPayment[],
  closingDate: string,
  closingDates: readonly string[],
): string | null {
  const paymentDates = payments
    .map(({ date }) => date)
    .filter((date) => isInCycle(date, closingDate, closingDates));
  return paymentDates.sort().at(-1) ?? null;
}

/**
 * Quita a fatura em que o pagamento foi menor porque a loja devolveu a diferença no cartão. O
 * estorno pode ter abatido a fatura seguinte, e não esta: por isso só vale com a soma exata e só até
 * o último pagamento, o que o banco já tinha abatido. Na dúvida, a fatura continua em aberto. Recebe
 * as faturas de um único cartão, já com o valor pago de `applyCardPayments`.
 */
export function settleWithRefunds<T extends StoredBill>(
  bills: readonly T[],
  payments: readonly CardPayment[],
  refunds: readonly CardRefund[],
): T[] {
  const closingDates = closingDatesOf(bills);
  return bills.map((bill) => {
    const { closingDate, paidCents, totalCents } = bill;
    if (closingDate === null || paidCents >= totalCents) return bill;
    const lastPaymentDate = lastPaymentDateInCycle(payments, closingDate, closingDates);
    if (lastPaymentDate === null) return bill;
    const refundCents = sumCents(
      refunds.filter(({ date }) => date > closingDate && date <= lastPaymentDate),
    );
    return paidCents + refundCents === totalCents ? { ...bill, paidCents: totalCents } : bill;
  });
}

function billsMatchingDebit(bills: readonly StoredBill[], debit: AccountDebit): StoredBill[] {
  const closingDates = closingDatesOf(bills);
  return bills.filter(
    ({ closingDate, totalCents }) =>
      closingDate !== null &&
      totalCents === debit.amountCents &&
      isInCycle(debit.date, closingDate, closingDates),
  );
}

/**
 * Ids das faturas quitadas por uma saída da conta do mesmo banco, que costuma chegar antes do
 * pagamento no extrato do cartão. A saída não diz qual cartão pagou: só vale com o valor exato, no
 * ciclo da fatura, e se servir para uma única fatura. Na dúvida, a fatura continua em aberto.
 */
export function findBillsPaidByDebit(
  billsByCard: ReadonlyMap<string, readonly StoredBill[]>,
  debits: readonly AccountDebit[],
): ReadonlySet<string> {
  const matchesByDebit = new Map<string, string[]>();
  for (const debit of debits) {
    const billIds = billsMatchingDebit(billsByCard.get(debit.cardId) ?? [], debit).map(
      (bill) => bill.id,
    );
    const earlierIds = matchesByDebit.get(debit.transactionId) ?? [];
    matchesByDebit.set(debit.transactionId, [...earlierIds, ...billIds]);
  }
  return new Set([...matchesByDebit.values()].filter((billIds) => billIds.length === 1).flat());
}

/**
 * Quita as faturas pagas pela conta. O débito costuma chegar antes de o banco liberar o limite do
 * cartão: `unreleasedCents` é o que o extrato dele ainda não mostra como pago. Recebe as faturas já com
 * o valor pago no próprio cartão.
 */
export function settleWithDebits<T extends StoredBill>(
  bills: readonly T[],
  debitedBillIds: ReadonlySet<string>,
): (T & { readonly unreleasedCents: number })[] {
  return bills.map((bill) => {
    const unreleasedCents = debitedBillIds.has(bill.id)
      ? Math.max(bill.totalCents - bill.paidCents, 0)
      : 0;
    return { ...bill, paidCents: bill.paidCents + unreleasedCents, unreleasedCents };
  });
}
