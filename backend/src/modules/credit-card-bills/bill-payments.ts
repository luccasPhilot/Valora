import type { StoredBill } from './bill-selection.js';

/** Pagamento de fatura que aparece no extrato do próprio cartão: sempre uma entrada. */
export interface CardPayment {
  readonly date: string;
  readonly amountCents: number;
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
function paidInStatementCents(
  closingDate: string,
  cycleEnd: string | null,
  payments: readonly CardPayment[],
): number {
  return payments
    .filter(({ date }) => date > closingDate && (cycleEnd === null || date <= cycleEnd))
    .reduce((sum, payment) => sum + payment.amountCents, 0);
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
    const cycleEnd = closingDates.find((date) => date > closingDate) ?? null;
    const statementCents = paidInStatementCents(closingDate, cycleEnd, payments);
    return { ...bill, paidCents: Math.max(bill.paidCents, statementCents) };
  });
}
