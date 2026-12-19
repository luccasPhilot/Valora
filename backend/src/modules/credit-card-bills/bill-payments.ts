import type { StoredBill } from './bill-selection.js';

/** Pagamento de fatura que aparece no extrato do próprio cartão: sempre uma entrada. */
export interface CardPayment {
  readonly date: string;
  readonly amountCents: number;
}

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
    const statementCents = payments
      .filter(({ date }) => isInCycle(date, closingDate, closingDates))
      .reduce((sum, payment) => sum + payment.amountCents, 0);
    return { ...bill, paidCents: Math.max(bill.paidCents, statementCents) };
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
