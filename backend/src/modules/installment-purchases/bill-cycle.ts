import { addMonthsKeepingDay, firstDayOfMonth, lastDayOfMonth } from '../../shared/dates.js';
import type { BillStatus } from '../credit-card-bills/bill-status.js';

export interface CycleBill {
  readonly closingDate: string | null;
  readonly dueDate: string;
  /** Situação efetiva, já com o extrato do cartão e o débito na conta. */
  readonly status: BillStatus;
}

export interface AssignedBill {
  /** Dia 1 do mês de vencimento, AAAA-MM-DD. */
  readonly month: string;
  /** A fatura não está gravada: fechamento e vencimento repetem os últimos conhecidos. */
  readonly isEstimated: boolean;
  readonly isPaid: boolean;
}

interface ClosedBill extends CycleBill {
  readonly closingDate: string;
}

function closedBillsInOrder(bills: readonly CycleBill[]): ClosedBill[] {
  return bills
    .flatMap(({ closingDate, ...bill }) => (closingDate === null ? [] : [{ ...bill, closingDate }]))
    .sort((left, right) => left.closingDate.localeCompare(right.closingDate));
}

function estimatedBill(dueDate: string, today: string): AssignedBill {
  return { month: firstDayOfMonth(dueDate), isEstimated: true, isPaid: dueDate < today };
}

/** Repete o último fechamento, mês a mês, até o primeiro que cobre a data. */
function estimateFrom(latest: ClosedBill, chargeDate: string, today: string): AssignedBill {
  let monthsAhead = 1;
  while (addMonthsKeepingDay(latest.closingDate, monthsAhead) < chargeDate) monthsAhead += 1;
  return estimatedBill(addMonthsKeepingDay(latest.dueDate, monthsAhead), today);
}

/**
 * A fatura em que cai um lançamento: a de menor fechamento igual ou posterior à data dele. `bills`
 * são de um único cartão. O `billForecastDate` do Pluggy não serve: nos dados reais ele aponta outro
 * mês em metade das parcelas.
 */
export function assignBill(
  chargeDate: string,
  bills: readonly CycleBill[],
  today: string,
): AssignedBill {
  const closedBills = closedBillsInOrder(bills);
  const stored = closedBills.find(({ closingDate }) => closingDate >= chargeDate);
  if (stored) {
    return {
      month: firstDayOfMonth(stored.dueDate),
      isEstimated: false,
      isPaid: stored.status === 'paid',
    };
  }
  const latest = closedBills.at(-1);
  if (latest) return estimateFrom(latest, chargeDate, today);
  // Cartão sem faturas: não se sabe o dia do vencimento, só vale como passado no fim do mês.
  return estimatedBill(lastDayOfMonth(chargeDate), today);
}

/** Vencimento da fatura aberta: a primeira repetição do da última fechada que ainda não passou. */
export function openBillDueDate(latestDueDate: string, today: string): string {
  let monthsAhead = 1;
  while (addMonthsKeepingDay(latestDueDate, monthsAhead) < today) monthsAhead += 1;
  return addMonthsKeepingDay(latestDueDate, monthsAhead);
}

/** Mês da fatura aberta (dia 1), na mesma contagem de `assignBill`: serve para comparar as parcelas. */
export function openBillMonth(bills: readonly CycleBill[], today: string): string {
  const latest = closedBillsInOrder(bills).at(-1);
  return firstDayOfMonth(latest ? openBillDueDate(latest.dueDate, today) : today);
}
