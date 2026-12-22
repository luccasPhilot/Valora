import { addMonthsKeepingDay, firstDayOfMonth } from '../../shared/dates.js';
import { percentWithOneDecimal } from '../../shared/percent.js';
import type { PurchaseSchedule, ScheduledInstallment } from './installment-schedule.js';

const COMMITMENT_MONTHS = 12;

export interface InstallmentMonth {
  /** Mês de vencimento da fatura (dia 1, AAAA-MM-DD). */
  readonly month: string;
  /** Soma das parcelas do mês, positiva: é o que vai sair. */
  readonly totalCents: number;
  /** Alguma parcela do mês tem fatura estimada. */
  readonly isEstimated: boolean;
}

export interface CardCommitment {
  readonly accountId: string;
  readonly remainingCents: number;
  readonly creditLimitCents: number | null;
  /** Quanto do limite as parcelas ocupam; nulo sem limite. */
  readonly limitPercent: number | null;
}

export interface Commitment {
  readonly months: readonly InstallmentMonth[];
  readonly remainingCents: number;
  readonly activeCount: number;
  readonly lastMonth: string | null;
  readonly cards: readonly CardCommitment[];
}

/** Soma as parcelas por mês de fatura, do mês de `today` até 11 à frente, sem meses zerados. */
export function sumByBillMonth(
  installments: readonly ScheduledInstallment[],
  today: string,
): InstallmentMonth[] {
  const firstMonth = firstDayOfMonth(today);
  const lastMonth = addMonthsKeepingDay(firstMonth, COMMITMENT_MONTHS - 1);
  const months = new Map<string, InstallmentMonth>();
  for (const { billMonth, amountCents, isEstimated } of installments) {
    if (billMonth === null || billMonth < firstMonth || billMonth > lastMonth) continue;
    const current = months.get(billMonth);
    months.set(billMonth, {
      month: billMonth,
      totalCents: (current?.totalCents ?? 0) + amountCents,
      isEstimated: isEstimated || (current?.isEstimated ?? false),
    });
  }
  return [...months.values()].sort((left, right) => left.month.localeCompare(right.month));
}

function sumRemaining(schedules: readonly PurchaseSchedule[]): number {
  return schedules.reduce((sum, { remainingCents }) => sum + remainingCents, 0);
}

function cardCommitments(
  activeSchedules: readonly PurchaseSchedule[],
  creditLimits: ReadonlyMap<string, number | null>,
): CardCommitment[] {
  const accountIds = [...new Set(activeSchedules.map(({ accountId }) => accountId))];
  return accountIds
    .map((accountId) => {
      const remainingCents = sumRemaining(
        activeSchedules.filter((schedule) => schedule.accountId === accountId),
      );
      const creditLimitCents = creditLimits.get(accountId) ?? null;
      const limitPercent = creditLimitCents
        ? percentWithOneDecimal(remainingCents, creditLimitCents)
        : null;
      return { accountId, remainingCents, creditLimitCents, limitPercent };
    })
    .sort((left, right) => right.remainingCents - left.remainingCents);
}

/** O compromisso das compras em andamento. `creditLimits` é o limite de cada cartão. */
export function buildCommitment(
  schedules: readonly PurchaseSchedule[],
  creditLimits: ReadonlyMap<string, number | null>,
  today: string,
): Commitment {
  const active = schedules.filter(({ status }) => status === 'active');
  const lastMonths = active.map(({ lastMonth }) => lastMonth).sort();
  return {
    months: sumByBillMonth(
      active.flatMap(({ installments }) => installments),
      today,
    ),
    remainingCents: sumRemaining(active),
    activeCount: active.length,
    lastMonth: lastMonths.at(-1) ?? null,
    cards: cardCommitments(active, creditLimits),
  };
}
