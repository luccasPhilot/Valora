import { todayInSaoPaulo } from '../../shared/dates.js';
import { NotFoundError, ValidationError } from '../../shared/errors.js';
import type { CreditCardBillsService } from '../credit-card-bills/credit-card-bills.service.js';
import { buildCommitment, type CardCommitment, type Commitment } from './commitment.js';
import type {
  InstallmentCard,
  InstallmentPurchasesRepository,
  InstallmentRecord,
} from './installment-purchases.repository.js';
import {
  buildSchedules,
  type PurchaseSchedule,
  type PurchaseStatus,
} from './installment-schedule.js';
import { groupIntoPurchases } from './purchase-grouping.js';

export type PurchaseRecord = PurchaseSchedule<InstallmentRecord>;

export interface PurchaseListRequest {
  readonly status: PurchaseStatus;
  readonly accountId?: string;
  readonly page: number;
  readonly limit: number;
}

export interface PurchasePage {
  readonly items: readonly PurchaseRecord[];
  readonly total: number;
}

export interface PurchasesSummary extends Commitment {
  readonly cards: readonly (CardCommitment & { readonly card: InstallmentCard })[];
}

/** O mínimo de uma transação para saber de qual compra ela é. */
export interface TransactionOfCard {
  readonly id: string;
  readonly installmentTotal: number | null;
  readonly account: { readonly id: string };
}

export interface InstallmentPurchasesServiceDependencies {
  readonly repository: Pick<InstallmentPurchasesRepository, 'findInstallments' | 'isCreditCard'>;
  readonly bills: Pick<CreditCardBillsService, 'billsWithStatus'>;
  readonly now: () => Date;
}

function newestFirst(left: PurchaseRecord, right: PurchaseRecord): number {
  return right.purchaseDate.localeCompare(left.purchaseDate) || left.id.localeCompare(right.id);
}

const ORDER_BY_STATUS = {
  active: newestFirst,
  finished: (left: PurchaseRecord, right: PurchaseRecord) =>
    right.lastMonth.localeCompare(left.lastMonth) || newestFirst(left, right),
} as const;

export class InstallmentPurchasesService {
  constructor(private readonly deps: InstallmentPurchasesServiceDependencies) {}

  // Pagina em memória: a compra só existe depois de juntar as parcelas, e são poucas centenas.
  async list({ status, accountId, page, limit }: PurchaseListRequest): Promise<PurchasePage> {
    const schedules = await this.findSchedules(accountId);
    const matching = schedules
      .filter((schedule) => schedule.status === status)
      .sort(ORDER_BY_STATUS[status]);
    const start = (page - 1) * limit;
    return { items: matching.slice(start, start + limit), total: matching.length };
  }

  /** Aceita o id de qualquer transação da compra. */
  async get(transactionId: string): Promise<PurchaseRecord> {
    const schedules = await this.findSchedules();
    const found = schedules.find(({ purchase }) => purchase.transactionIds.includes(transactionId));
    if (!found) {
      throw new NotFoundError(`Transação ${transactionId} não é de uma compra parcelada`);
    }
    return found;
  }

  async summary(accountId?: string): Promise<PurchasesSummary> {
    const schedules = await this.findSchedules(accountId);
    const cards = new Map(
      schedules.map(({ accountId: cardId, purchase }) => [cardId, purchase.latest.card]),
    );
    const creditLimits = new Map(
      [...cards].map(([cardId, card]) => [cardId, card.creditLimitCents]),
    );
    const commitment = buildCommitment(schedules, creditLimits, todayInSaoPaulo(this.deps.now()));
    return {
      ...commitment,
      cards: commitment.cards.flatMap((cardCommitment) => {
        const card = cards.get(cardCommitment.accountId);
        return card ? [{ ...cardCommitment, card }] : [];
      }),
    };
  }

  /** Id da compra de cada transação parcelada, numa consulta só. As que não são de compra ficam fora. */
  async purchaseIdsOf(
    transactions: readonly TransactionOfCard[],
  ): Promise<ReadonlyMap<string, string>> {
    const cardIds = transactions
      .filter(({ installmentTotal }) => (installmentTotal ?? 0) > 1)
      .map(({ account }) => account.id);
    const installments = await this.deps.repository.findInstallments([...new Set(cardIds)]);
    return new Map(
      groupIntoPurchases(installments).flatMap(({ first, transactionIds }) =>
        transactionIds.map((transactionId): [string, string] => [transactionId, first.id]),
      ),
    );
  }

  private async findSchedules(accountId?: string): Promise<PurchaseRecord[]> {
    if (accountId !== undefined) await this.assertIsCreditCard(accountId);
    const today = todayInSaoPaulo(this.deps.now());
    const installments = await this.deps.repository.findInstallments(
      accountId === undefined ? undefined : [accountId],
    );
    const cardIds = [...new Set(installments.map((installment) => installment.accountId))];
    const billsByCard = await this.deps.bills.billsWithStatus(cardIds, today);
    return buildSchedules(installments, billsByCard, today);
  }

  private async assertIsCreditCard(accountId: string): Promise<void> {
    if (await this.deps.repository.isCreditCard(accountId)) return;
    throw new ValidationError(`A conta ${accountId} não é um cartão de crédito`, {
      details: [{ field: 'accountId', message: 'Escolha um cartão de crédito' }],
    });
  }
}
