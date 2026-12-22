import { todayInSaoPaulo } from '../../shared/dates.js';
import { type InstallmentMonth, sumByBillMonth } from '../installment-purchases/commitment.js';
import type { InstallmentPurchasesRepository } from '../installment-purchases/installment-purchases.repository.js';
import {
  buildSchedules,
  type PurchaseSchedule,
} from '../installment-purchases/installment-schedule.js';
import {
  applyCardPayments,
  findBillsPaidByDebit,
  oldestClosingDate,
  settleWithRefunds,
} from './bill-payments.js';
import { type BillView, fallbackCurrentBill, selectBills } from './bill-selection.js';
import { type BillStatus, billStatus } from './bill-status.js';
import type {
  CardBill,
  CardRecord,
  CreditCardBillsRepository,
} from './credit-card-bills.repository.js';

export interface CardBillWithStatus extends CardBill {
  readonly status: BillStatus;
}

export interface CardBills {
  readonly accountId: string;
  readonly accountName: string;
  readonly lastDigits: string | null;
  readonly institutionName: string | null;
  readonly currentBill: BillView | null;
  readonly upcomingBills: readonly BillView[];
  readonly futureInstallments: readonly InstallmentMonth[];
}

export interface CreditCardBillsServiceDependencies {
  readonly repository: CreditCardBillsRepository;
  readonly installments: Pick<InstallmentPurchasesRepository, 'findInstallments'>;
  readonly now: () => Date;
}

function groupByAccount<T extends { readonly accountId: string }>(rows: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    groups.set(row.accountId, [...(groups.get(row.accountId) ?? []), row]);
  }
  return groups;
}

export class CreditCardBillsService {
  constructor(private readonly deps: CreditCardBillsServiceDependencies) {}

  // Sem paginação: são poucos cartões (no máximo 5 bancos, decisão em docs/03-arquitetura.md).
  async overview(): Promise<CardBills[]> {
    const today = todayInSaoPaulo(this.deps.now());
    const cards = await this.deps.repository.findVisibleCards();
    const accountIds = cards.map((card) => card.id);
    const [billsByCard, installments] = await Promise.all([
      this.billsWithStatus(accountIds, today),
      this.deps.installments.findInstallments(accountIds),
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
  private async findBillsByCard(cardIds: readonly string[]): Promise<Map<string, CardBill[]>> {
    const { repository } = this.deps;
    // O débito pode ter pago um cartão oculto do mesmo banco: ele também entra na comparação.
    const accountIds = await repository.findCardIdsOfSameBanks(cardIds);
    const bills = await repository.findBills(accountIds);
    const billsByCard = groupByAccount(bills);
    const afterDate = oldestClosingDate(bills);
    if (afterDate === null) return billsByCard;
    const [payments, refunds, debits] = await Promise.all([
      repository.findPayments(accountIds, afterDate),
      repository.findRefunds(accountIds, afterDate),
      repository.findAccountDebits(accountIds, afterDate),
    ]);
    const paymentsByCard = groupByAccount(payments);
    const refundsByCard = groupByAccount(refunds);
    const debitedBillIds = findBillsPaidByDebit(billsByCard, debits);
    return new Map(
      [...billsByCard].map(([accountId, cardBills]) => {
        const cardPayments = paymentsByCard.get(accountId) ?? [];
        const paidBills = settleWithRefunds(
          applyCardPayments(cardBills, cardPayments),
          cardPayments,
          refundsByCard.get(accountId) ?? [],
        );
        return [
          accountId,
          paidBills.map((bill) =>
            debitedBillIds.has(bill.id)
              ? { ...bill, paidCents: Math.max(bill.paidCents, bill.totalCents) }
              : bill,
          ),
        ];
      }),
    );
  }

  private buildCard(
    card: CardRecord,
    context: {
      readonly bills: readonly CardBill[];
      readonly schedules: readonly PurchaseSchedule[];
      readonly today: string;
    },
  ): CardBills {
    const { bills, schedules, today } = context;
    // As recebidas já estão na fatura atual ou nas próximas.
    const projected = schedules
      .flatMap(({ installments }) => installments)
      .filter(({ status }) => status === 'projected');
    const selected = selectBills(bills, today);
    const currentBill =
      selected.current ??
      fallbackCurrentBill(
        {
          balanceCents: card.balanceCents,
          accountDueDate: card.accountDueDate,
          // As faturas chegam em ordem de vencimento: a última é a mais recente.
          latestBillDueDate: bills.at(-1)?.dueDate ?? null,
        },
        today,
      );
    return {
      accountId: card.id,
      accountName: card.name,
      lastDigits: card.lastDigits,
      institutionName: card.institutionName,
      currentBill,
      upcomingBills: selected.upcoming,
      futureInstallments: sumByBillMonth(projected, today),
    };
  }
}
