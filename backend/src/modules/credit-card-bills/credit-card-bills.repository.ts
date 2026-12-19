import { and, asc, eq, gt, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { DbExecutor } from '../../db/database.js';
import {
  accounts,
  categories,
  connections,
  creditCardBills,
  transactions,
} from '../../db/schema.js';
import type { DefaultCategoryKey } from '../categories/seed/default-categories.js';
import { accountIsOfActiveConnection } from '../connections/active-connection.js';
import type { AccountDebit, CardPayment } from './bill-payments.js';
import type { StoredBill } from './bill-selection.js';
import type { InstallmentTransaction } from './installment-projection.js';

const DATE_PREFIX_PATTERN = /^\d{4}-\d{2}-\d{2}/;
const DATE_LENGTH = 10;
const CARD_PAYMENT_CATEGORY: DefaultCategoryKey = 'credit_card_payment';
// No extrato do cartão, o Pluggy classifica o pagamento de alguns bancos como transferência.
const CARD_STATEMENT_PAYMENT_CATEGORIES: readonly DefaultCategoryKey[] = [
  CARD_PAYMENT_CATEGORY,
  'account_transfer',
];

export interface CardRecord {
  readonly id: string;
  readonly name: string;
  readonly lastDigits: string | null;
  readonly institutionName: string | null;
  /** O valor da fatura atual. */
  readonly balanceCents: number | null;
  /** `creditData.balanceDueDate` dos dados da conta, em AAAA-MM-DD. Costuma estar velho ou nulo. */
  readonly accountDueDate: string | null;
}

export interface CardBill extends StoredBill {
  readonly accountId: string;
}

export interface CardInstallment extends InstallmentTransaction {
  readonly accountId: string;
}

export interface CardStatementPayment extends CardPayment {
  readonly accountId: string;
}

// O Pluggy manda a data como texto ISO, com ou sem hora (`2026-10-10` ou `2026-10-10T00:00:00.000Z`).
// É data de calendário: vale o dia escrito, sem converter de fuso.
function toDueDate(value: string | null): string | null {
  if (value === null) return null;
  return DATE_PREFIX_PATTERN.test(value) ? value.slice(0, DATE_LENGTH) : null;
}

export class CreditCardBillsRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Cartões não ocultos, de bancos ativos. O `raw` fica aqui dentro: só o vencimento sai dele. */
  async findVisibleCards(): Promise<CardRecord[]> {
    const rows = await this.db
      .select({
        id: accounts.id,
        name: accounts.name,
        lastDigits: accounts.numberLastDigits,
        institutionName: connections.institutionName,
        balanceCents: accounts.balanceCents,
        rawDueDate: sql<string | null>`${accounts.raw} #>> '{creditData,balanceDueDate}'`,
      })
      .from(accounts)
      .leftJoin(connections, eq(connections.id, accounts.connectionId))
      .where(
        and(
          eq(accounts.type, 'credit_card'),
          eq(accounts.isHidden, false),
          accountIsOfActiveConnection,
        ),
      )
      .orderBy(asc(connections.institutionName), asc(accounts.name));
    return rows.map(({ rawDueDate, ...card }) => ({
      ...card,
      accountDueDate: toDueDate(rawDueDate),
    }));
  }

  /** Os cartões informados e os outros do mesmo banco, inclusive os ocultos. */
  async findCardIdsOfSameBanks(cardIds: readonly string[]): Promise<string[]> {
    if (cardIds.length === 0) return [];
    const bankIds = this.db
      .select({ id: accounts.connectionId })
      .from(accounts)
      .where(inArray(accounts.id, [...cardIds]));
    const rows = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.type, 'credit_card'),
          or(inArray(accounts.id, [...cardIds]), inArray(accounts.connectionId, bankIds)),
        ),
      );
    return rows.map((row) => row.id);
  }

  async findBills(accountIds: readonly string[]): Promise<CardBill[]> {
    if (accountIds.length === 0) return [];
    return this.db
      .select({
        accountId: creditCardBills.accountId,
        id: creditCardBills.id,
        dueDate: creditCardBills.dueDate,
        closingDate: creditCardBills.closingDate,
        totalCents: creditCardBills.totalCents,
        paidCents: creditCardBills.paidCents,
      })
      .from(creditCardBills)
      .where(inArray(creditCardBills.accountId, accountIds))
      .orderBy(asc(creditCardBills.dueDate));
  }

  /** Entradas dos cartões em "Pagamento de fatura" ou "Transferência entre contas", depois de `afterDate`. */
  async findPayments(
    accountIds: readonly string[],
    afterDate: string,
  ): Promise<CardStatementPayment[]> {
    if (accountIds.length === 0) return [];
    return this.db
      .select({
        accountId: transactions.accountId,
        date: transactions.date,
        amountCents: transactions.amountCents,
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          inArray(transactions.accountId, accountIds),
          inArray(categories.seedKey, [...CARD_STATEMENT_PAYMENT_CATEGORIES]),
          gt(transactions.amountCents, 0),
          gt(transactions.date, afterDate),
        ),
      );
  }

  /** Saídas em "Pagamento de fatura" nas contas do mesmo banco de cada cartão, depois de `afterDate`. */
  async findAccountDebits(cardIds: readonly string[], afterDate: string): Promise<AccountDebit[]> {
    if (cardIds.length === 0) return [];
    const cards = alias(accounts, 'cards');
    return this.db
      .select({
        transactionId: transactions.id,
        cardId: cards.id,
        date: transactions.date,
        amountCents: sql<number>`-${transactions.amountCents}`.mapWith(Number),
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .innerJoin(cards, eq(cards.connectionId, accounts.connectionId))
      .where(
        and(
          inArray(cards.id, [...cardIds]),
          inArray(accounts.type, ['checking', 'savings']),
          eq(categories.seedKey, CARD_PAYMENT_CATEGORY),
          lt(transactions.amountCents, 0),
          gt(transactions.date, afterDate),
        ),
      );
  }

  /** Compras parceladas dos cartões desde `fromDate`: só as saídas, que é o que gera parcela futura. */
  async findInstallments(
    accountIds: readonly string[],
    fromDate: string,
  ): Promise<CardInstallment[]> {
    if (accountIds.length === 0) return [];
    const rows = await this.db
      .select({
        accountId: transactions.accountId,
        descriptionNormalized: transactions.descriptionNormalized,
        date: transactions.date,
        amountCents: transactions.amountCents,
        installmentNumber: transactions.installmentNumber,
        installmentTotal: transactions.installmentTotal,
      })
      .from(transactions)
      .where(
        and(
          inArray(transactions.accountId, accountIds),
          gt(transactions.installmentTotal, 1),
          lt(transactions.amountCents, 0),
          gte(transactions.date, fromDate),
        ),
      );
    return rows.flatMap(({ installmentNumber, installmentTotal, ...row }) =>
      installmentNumber === null || installmentTotal === null
        ? []
        : [{ ...row, installmentNumber, installmentTotal }],
    );
  }
}
