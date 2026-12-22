import { addMonthsKeepingDay } from '../../shared/dates.js';
import { assignBill, type CycleBill } from './bill-cycle.js';
import {
  groupIntoPurchases,
  type InstallmentPurchase,
  type InstallmentTransaction,
} from './purchase-grouping.js';

export type InstallmentStatus = 'received' | 'projected' | 'before_history';
export type PurchaseStatus = 'active' | 'finished';

export interface ScheduledInstallment {
  readonly number: number;
  /** Positivo: é o que sai. */
  readonly amountCents: number;
  readonly status: InstallmentStatus;
  readonly isPaid: boolean;
  /** Dia 1 do mês de vencimento da fatura; nulo em `before_history`. */
  readonly billMonth: string | null;
  readonly isEstimated: boolean;
  readonly date: string | null;
  /** Só em `received`. */
  readonly transactionId: string | null;
}

/** Uma compra parcelada inteira, com os valores em centavos positivos. */
export interface PurchaseSchedule<T extends InstallmentTransaction = InstallmentTransaction> {
  readonly purchase: InstallmentPurchase<T>;
  readonly id: string;
  readonly accountId: string;
  readonly status: PurchaseStatus;
  readonly purchaseDate: string;
  readonly installmentCents: number;
  readonly totalCents: number;
  readonly paidCents: number;
  readonly remainingCents: number;
  readonly paidCount: number;
  readonly currentNumber: number;
  readonly installmentTotal: number;
  /** Mês da fatura da última parcela (dia 1). */
  readonly lastMonth: string;
  readonly installments: readonly ScheduledInstallment[];
}

interface ScheduleContext {
  /** Faturas do cartão da compra, com a situação efetiva. */
  readonly bills: readonly CycleBill[];
  readonly today: string;
}

/** Data prevista de uma parcela, a partir da recebida de maior número: uma por mês, no mesmo dia. */
function projectedDate({ latest }: InstallmentPurchase, number: number): string {
  return addMonthsKeepingDay(latest.date, number - latest.installmentNumber);
}

// As faturas dela são mais velhas que tudo o que o Valora guarda: não há mês, e conta como paga.
function beforeHistory(purchase: InstallmentPurchase, number: number): ScheduledInstallment {
  return {
    number,
    amountCents: -purchase.first.amountCents,
    status: 'before_history',
    isPaid: true,
    billMonth: null,
    isEstimated: false,
    date: null,
    transactionId: null,
  };
}

function scheduleInstallment(
  purchase: InstallmentPurchase,
  number: number,
  { bills, today }: ScheduleContext,
): ScheduledInstallment {
  if (number < purchase.first.installmentNumber) return beforeHistory(purchase, number);
  const received = purchase.received.find(({ installmentNumber }) => installmentNumber === number);
  const date = received?.date ?? projectedDate(purchase, number);
  const bill = assignBill(date, bills, today);
  return {
    number,
    amountCents: -(received ?? purchase.latest).amountCents,
    status: received ? 'received' : 'projected',
    isPaid: bill.isPaid,
    billMonth: bill.month,
    isEstimated: bill.isEstimated,
    date,
    transactionId: received?.id ?? null,
  };
}

function purchaseDateOf({ first, received }: InstallmentPurchase): string {
  const informed = received.find(({ purchaseDate }) => purchaseDate !== null)?.purchaseDate;
  return informed ?? addMonthsKeepingDay(first.date, 1 - first.installmentNumber);
}

function sumCents(installments: readonly ScheduledInstallment[]): number {
  return installments.reduce((sum, installment) => sum + installment.amountCents, 0);
}

export function buildSchedule<T extends InstallmentTransaction>(
  purchase: InstallmentPurchase<T>,
  context: ScheduleContext,
): PurchaseSchedule<T> {
  const { first, latest } = purchase;
  const { installmentTotal } = latest;
  const installments = Array.from({ length: installmentTotal }, (_, index) =>
    scheduleInstallment(purchase, index + 1, context),
  );
  const paid = installments.filter(({ isPaid }) => isPaid);
  const totalCents = sumCents(installments);
  const paidCents = sumCents(paid);
  const lastDate = projectedDate(purchase, installmentTotal);
  return {
    purchase,
    id: first.id,
    accountId: first.accountId,
    status: paid.length === installmentTotal ? 'finished' : 'active',
    purchaseDate: purchaseDateOf(purchase),
    installmentCents: -latest.amountCents,
    totalCents,
    paidCents,
    remainingCents: totalCents - paidCents,
    paidCount: paid.length,
    currentNumber: latest.installmentNumber,
    installmentTotal,
    lastMonth: assignBill(lastDate, context.bills, context.today).month,
    installments,
  };
}

/** Todas as compras das parcelas informadas, cada uma com as faturas do próprio cartão. */
export function buildSchedules<T extends InstallmentTransaction>(
  transactions: readonly T[],
  billsByCard: ReadonlyMap<string, readonly CycleBill[]>,
  today: string,
): PurchaseSchedule<T>[] {
  return groupIntoPurchases(transactions).map((purchase) =>
    buildSchedule(purchase, { bills: billsByCard.get(purchase.first.accountId) ?? [], today }),
  );
}
