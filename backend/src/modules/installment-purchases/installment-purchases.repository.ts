import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { accounts, categories, connections, transactions } from '../../db/schema.js';
import { matchInstitutionBrand } from '../brands/brand-matcher.js';
import { accountIsOfActiveConnection } from '../connections/active-connection.js';
import {
  type CategoryKind,
  categoryKindSchema,
  merchantBrandIdOf,
} from '../transactions/transactions.repository.js';
import type { InstallmentTransaction } from './purchase-grouping.js';

export interface InstallmentCard {
  readonly id: string;
  readonly name: string;
  readonly lastDigits: string | null;
  readonly brandId: string | null;
  readonly creditLimitCents: number | null;
}

export interface InstallmentCategory {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly kind: CategoryKind;
}

export interface InstallmentRecord extends InstallmentTransaction {
  readonly description: string;
  readonly merchantBrandId: string | null;
  readonly category: InstallmentCategory | null;
  readonly card: InstallmentCard;
}

function selectInstallments(db: DbExecutor) {
  return db
    .select({
      id: transactions.id,
      date: transactions.date,
      purchaseDate: transactions.purchaseDate,
      description: transactions.description,
      descriptionNormalized: transactions.descriptionNormalized,
      amountCents: transactions.amountCents,
      status: transactions.status,
      installmentNumber: transactions.installmentNumber,
      installmentTotal: transactions.installmentTotal,
      category: {
        id: categories.id,
        name: categories.name,
        icon: categories.icon,
        kind: categories.kind,
      },
      accountId: accounts.id,
      accountName: accounts.name,
      lastDigits: accounts.numberLastDigits,
      creditLimitCents: accounts.creditLimitCents,
      institutionName: connections.institutionName,
      merchantName: sql<string | null>`${transactions.raw}->'merchant'->>'name'`,
      merchantBusinessName: sql<string | null>`${transactions.raw}->'merchant'->>'businessName'`,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(connections, eq(connections.id, accounts.connectionId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId));
}

type InstallmentRow = Awaited<ReturnType<typeof selectInstallments>>[number];

/** Parcela de saída do Open Finance num cartão de banco ativo. */
const isInstallmentCharge = and(
  eq(accounts.type, 'credit_card'),
  accountIsOfActiveConnection,
  eq(transactions.source, 'open_finance'),
  gt(transactions.installmentTotal, 1),
  lt(transactions.amountCents, 0),
);

function toRecords(row: InstallmentRow): InstallmentRecord[] {
  const { installmentNumber, installmentTotal, category, institutionName } = row;
  if (installmentNumber === null || installmentTotal === null) return [];
  return [
    {
      id: row.id,
      accountId: row.accountId,
      date: row.date,
      purchaseDate: row.purchaseDate,
      description: row.description,
      descriptionNormalized: row.descriptionNormalized,
      amountCents: row.amountCents,
      isPending: row.status === 'pending',
      installmentNumber,
      installmentTotal,
      merchantBrandId: merchantBrandIdOf({ ...row, categoryKind: category?.kind ?? null }),
      category: category && { ...category, kind: categoryKindSchema.parse(category.kind) },
      card: {
        id: row.accountId,
        name: row.accountName,
        lastDigits: row.lastDigits,
        brandId:
          institutionName === null ? null : (matchInstitutionBrand(institutionName)?.id ?? null),
        creditLimitCents: row.creditLimitCents,
      },
    },
  ];
}

export class InstallmentPurchasesRepository {
  constructor(private readonly db: DbExecutor) {}

  /**
   * As parcelas de saída do Open Finance nos cartões não ocultos de bancos ativos, sem o `raw`.
   * Sem `cardIds`, de todos eles.
   */
  async findInstallments(cardIds?: readonly string[]): Promise<InstallmentRecord[]> {
    if (cardIds?.length === 0) return [];
    const rows = await selectInstallments(this.db).where(
      and(
        isInstallmentCharge,
        eq(accounts.isHidden, false),
        cardIds ? inArray(accounts.id, [...cardIds]) : undefined,
      ),
    );
    return rows.flatMap(toRecords);
  }

  /** As parcelas dos cartões informados, inclusive dos ocultos: a tela Contas mostra a fatura deles. */
  async findInstallmentsOfCards(cardIds: readonly string[]): Promise<InstallmentRecord[]> {
    if (cardIds.length === 0) return [];
    const rows = await selectInstallments(this.db).where(
      and(isInstallmentCharge, inArray(accounts.id, [...cardIds])),
    );
    return rows.flatMap(toRecords);
  }

  async isCreditCard(accountId: string): Promise<boolean> {
    const [card] = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.id, accountId), eq(accounts.type, 'credit_card')));
    return card !== undefined;
  }
}
