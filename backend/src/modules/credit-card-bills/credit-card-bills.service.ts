import { firstDayOfMonth, todayInSaoPaulo } from '../../shared/dates.js';
import { openBillMonth } from '../installment-purchases/bill-cycle.js';
import { type InstallmentMonth, sumByBillMonth } from '../installment-purchases/commitment.js';
import type { InstallmentPurchasesRepository } from '../installment-purchases/installment-purchases.repository.js';
import {
  buildSchedules,
  type PurchaseSchedule,
  type ScheduledInstallment,
} from '../installment-purchases/installment-schedule.js';
import {
  type AccountDebit,
  applyCardPayments,
  findBillsPaidByDebit,
  oldestClosingDate,
  settleWithDebits,
  settleWithRefunds,
} from './bill-payments.js';
import { type BillView, fallbackCurrentBill, selectBills } from './bill-selection.js';
import { type BillStatus, billStatus } from './bill-status.js';
import type {
  CardBill,
  CardRecord,
  CardStatementPayment,
  CardStatementRefund,
  CreditCardBillsRepository,
} from './credit-card-bills.repository.js';

interface SettledBill extends CardBill {
  /** O que só o débito na conta pagou: o banco ainda não liberou esse limite. */
  readonly unreleasedCents: number;
}

export interface CardBillWithStatus extends SettledBill {
  readonly status: BillStatus;
}

export interface CurrentBillInstallments {
  /** Mês de vencimento da fatura atual (dia 1, AAAA-MM-DD). */
  readonly month: string;
  readonly totalCents: number;
}

export interface CardBills {
  readonly accountId: string;
  readonly accountName: string;
  readonly lastDigits: string | null;
  readonly institutionName: string | null;
  readonly currentBill: BillView | null;
  readonly upcomingBills: readonly BillView[];
  /** As parcelas que já estão no valor da fatura atual; nulo sem nenhuma. */
  readonly currentBillInstallments: CurrentBillInstallments | null;
  /** As parcelas das faturas depois da última listada (a atual ou a mais distante das próximas). */
  readonly futureInstallments: readonly InstallmentMonth[];
}

export interface CreditCardBillsServiceDependencies {
  readonly repository: CreditCardBillsRepository;
  readonly installments: Pick<InstallmentPurchasesRepository, 'findInstallmentsOfCards'>;
  readonly now: () => Date;
}

/** O que pode ter pago as faturas: o extrato dos cartões, os estornos e as contas dos bancos. */
interface BillSettlements {
  readonly payments: readonly CardStatementPayment[];
  readonly refunds: readonly CardStatementRefund[];
  readonly debits: readonly AccountDebit[];
}

interface CardContext {
  readonly bills: readonly CardBillWithStatus[];
  readonly schedules: readonly PurchaseSchedule[];
  readonly today: string;
}

function groupByAccount<T extends { readonly accountId: string }>(rows: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    groups.set(row.accountId, [...(groups.get(row.accountId) ?? []), row]);
  }
  return groups;
}

function sumCents(installments: readonly ScheduledInstallment[]): number {
  return installments.reduce((sum, { amountCents }) => sum + amountCents, 0);
}

function billMonthOf(bill: BillView | null | undefined): string | null {
  return bill?.dueDate ? firstDayOfMonth(bill.dueDate) : null;
}

function installmentsOfMonth(
  installments: readonly ScheduledInstallment[],
  month: string,
): CurrentBillInstallments | null {
  const ofMonth = installments.filter(({ billMonth }) => billMonth === month);
  return ofMonth.length > 0 ? { month, totalCents: sumCents(ofMonth) } : null;
}

/** A fatura aberta: o saldo do cartão sem as parcelas seguintes nem a última fatura, se já paga. */
function openBillOf(
  card: CardRecord,
  laterInstallments: readonly ScheduledInstallment[],
  { bills, today }: CardContext,
): BillView | null {
  // As faturas chegam em ordem de vencimento: a última é a mais recente.
  const latestBill = bills.at(-1);
  return fallbackCurrentBill(
    {
      balanceCents: card.balanceCents,
      laterInstallmentsCents: sumCents(laterInstallments),
      unreleasedCents: latestBill?.unreleasedCents ?? 0,
      accountDueDate: card.accountDueDate,
      latestBillDueDate: latestBill?.dueDate ?? null,
    },
    today,
  );
}

export class CreditCardBillsService {
  constructor(private readonly deps: CreditCardBillsServiceDependencies) {}

  // Sem paginação: são poucos cartões (no máximo 5 bancos, decisão em docs/03-arquitetura.md).
  async overview(): Promise<CardBills[]> {
    const cards = await this.deps.repository.findCards();
    return this.buildCards(cards.filter(({ isHidden }) => !isHidden));
  }

  /** O que falta pagar da fatura atual de cada cartão, inclusive dos ocultos; nulo sem fatura atual. */
  async currentBillCentsByCard(): Promise<ReadonlyMap<string, number | null>> {
    const cards = await this.buildCards(await this.deps.repository.findCards());
    return new Map(
      cards.map(({ accountId, currentBill }) => [
        accountId,
        currentBill && currentBill.totalCents - currentBill.paidCents,
      ]),
    );
  }

  private async buildCards(cards: readonly CardRecord[]): Promise<CardBills[]> {
    const today = todayInSaoPaulo(this.deps.now());
    const accountIds = cards.map((card) => card.id);
    const [billsByCard, installments] = await Promise.all([
      this.billsWithStatus(accountIds, today),
      this.deps.installments.findInstallmentsOfCards(accountIds),
    ]);
    const schedulesByCard = groupByAccount(buildSchedules(installments, billsByCard, today));
    return cards.map((card) =>
      this.buildCard(card, {
        bills: billsByCard.get(card.id) ?? [],
        schedules: schedulesByCard.get(card.id) ?? [],
        today,
      }),
    );
  }

  /** As faturas de cada cartão com a situação efetiva. Traz também as dos outros cartões do banco. */
  async billsWithStatus(
    cardIds: readonly string[],
    today: string,
  ): Promise<Map<string, CardBillWithStatus[]>> {
    const billsByCard = await this.findBillsByCard(cardIds);
    return new Map(
      [...billsByCard].map(([cardId, bills]) => [
        cardId,
        bills.map((bill) => ({ ...bill, status: billStatus(bill, today) })),
      ]),
    );
  }

  /**
   * As faturas de cada cartão, com o valor pago já considerando o extrato dele, os estornos e a
   * conta do banco.
   */
  private async findBillsByCard(cardIds: readonly string[]): Promise<Map<string, SettledBill[]>> {
    const { repository } = this.deps;
    // O débito pode ter pago um cartão oculto do mesmo banco: ele também entra na comparação.
    const accountIds = await repository.findCardIdsOfSameBanks(cardIds);
    const bills = await repository.findBills(accountIds);
    const billsByCard = groupByAccount(bills);
    const { payments, refunds, debits } = await this.findSettlements(
      accountIds,
      oldestClosingDate(bills),
    );
    const paymentsByCard = groupByAccount(payments);
    const refundsByCard = groupByAccount(refunds);
    const debitedBillIds = findBillsPaidByDebit(billsByCard, debits);
    return new Map(
      [...billsByCard].map(([accountId, cardBills]) => {
        const cardPayments = paymentsByCard.get(accountId) ?? [];
        const paidOnCard = settleWithRefunds(
          applyCardPayments(cardBills, cardPayments),
          cardPayments,
          refundsByCard.get(accountId) ?? [],
        );
        return [accountId, settleWithDebits(paidOnCard, debitedBillIds)];
      }),
    );
  }

  private async findSettlements(
    accountIds: readonly string[],
    afterDate: string | null,
  ): Promise<BillSettlements> {
    const { repository } = this.deps;
    if (afterDate === null) return { payments: [], refunds: [], debits: [] };
    const [payments, refunds, debits] = await Promise.all([
      repository.findPayments(accountIds, afterDate),
      repository.findRefunds(accountIds, afterDate),
      repository.findAccountDebits(accountIds, afterDate),
    ]);
    return { payments, refunds, debits };
  }

  private buildCard(card: CardRecord, context: CardContext): CardBills {
    const { bills, schedules, today } = context;
    const selected = selectBills(bills, today);
    const currentMonth = billMonthOf(selected.current) ?? openBillMonth(bills, today);
    const lastListedMonth = billMonthOf(selected.upcoming.at(-1)) ?? currentMonth;
    const installments = schedules.flatMap((schedule) => schedule.installments);
    const later = installments.filter(
      ({ billMonth }) => billMonth !== null && billMonth > lastListedMonth,
    );
    return {
      accountId: card.id,
      accountName: card.name,
      lastDigits: card.lastDigits,
      institutionName: card.institutionName,
      currentBill: selected.current ?? openBillOf(card, later, context),
      upcomingBills: selected.upcoming,
      currentBillInstallments: installmentsOfMonth(installments, currentMonth),
      futureInstallments: sumByBillMonth(later, today),
    };
  }
}
