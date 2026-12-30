import { eq } from 'drizzle-orm';

import type { Db } from '../../src/db/database.js';
import type { transactions } from '../../src/db/schema.js';
import {
  accounts,
  balanceSnapshots,
  categories,
  connections,
  investments,
  investmentSnapshots,
  marketIndices,
} from '../../src/db/schema.js';

export async function insertAccount(db: Db): Promise<string> {
  const [connection] = await db
    .insert(connections)
    .values({ pluggyItemId: `item-${crypto.randomUUID()}`, institutionName: 'Banco de teste' })
    .returning({ id: connections.id });
  const [account] = await db
    .insert(accounts)
    .values({ connectionId: connection?.id, type: 'checking', name: 'Conta corrente' })
    .returning({ id: accounts.id });
  if (!account) throw new Error('Fixture: conta não foi criada');
  return account.id;
}

export async function insertConnection(
  db: Db,
  overrides: Partial<typeof connections.$inferInsert> = {},
): Promise<string> {
  const [connection] = await db
    .insert(connections)
    .values({
      pluggyItemId: `item-${crypto.randomUUID()}`,
      institutionName: 'Banco de teste',
      ...overrides,
    })
    .returning({ id: connections.id });
  if (!connection) throw new Error('Fixture: conexão não foi criada');
  return connection.id;
}

export async function insertAccountWith(
  db: Db,
  overrides: Partial<typeof accounts.$inferInsert> = {},
): Promise<string> {
  const [account] = await db
    .insert(accounts)
    .values({ type: 'checking', name: 'Conta corrente', ...overrides })
    .returning({ id: accounts.id });
  if (!account) throw new Error('Fixture: conta não foi criada');
  return account.id;
}

export async function insertCategory(db: Db): Promise<string> {
  const [category] = await db
    .insert(categories)
    .values({ name: `Categoria ${crypto.randomUUID()}`, kind: 'expense', icon: 'shopping-cart' })
    .returning({ id: categories.id });
  if (!category) throw new Error('Fixture: categoria não foi criada');
  return category.id;
}

export async function insertCategoryOfKind(
  db: Db,
  kind: 'expense' | 'income' | 'transfer',
  name: string,
): Promise<string> {
  const [category] = await db
    .insert(categories)
    .values({ name, kind, icon: 'wallet' })
    .returning({ id: categories.id });
  if (!category) throw new Error('Fixture: categoria não foi criada');
  return category.id;
}

/** A categoria padrão "Pagamento de fatura", que o seed cria pela `seed_key`. */
export async function insertCardPaymentCategory(db: Db): Promise<string> {
  const [category] = await db
    .insert(categories)
    .values({
      seedKey: 'credit_card_payment',
      name: 'Pagamento de fatura',
      kind: 'transfer',
      icon: 'credit-card',
    })
    .returning({ id: categories.id });
  if (!category) throw new Error('Fixture: categoria de pagamento não foi criada');
  return category.id;
}

/** A categoria padrão "Transferência entre contas", que o seed cria pela `seed_key`. */
export async function insertAccountTransferCategory(db: Db): Promise<string> {
  const [category] = await db
    .insert(categories)
    .values({
      seedKey: 'account_transfer',
      name: 'Transferência entre contas',
      kind: 'transfer',
      icon: 'arrow-left-right',
    })
    .returning({ id: categories.id });
  if (!category) throw new Error('Fixture: categoria de transferência não foi criada');
  return category.id;
}

type TransactionOverrides = Partial<typeof transactions.$inferInsert>;

export function transactionValues(
  accountId: string,
  overrides: TransactionOverrides = {},
): typeof transactions.$inferInsert {
  return {
    accountId,
    source: 'open_finance',
    date: '2026-11-03',
    description: 'Compra de teste',
    descriptionNormalized: 'COMPRA DE TESTE',
    amountCents: -8990,
    status: 'posted',
    ...overrides,
  };
}

export async function insertInvestmentWith(
  db: Db,
  connectionId: string,
  balanceCents: number,
): Promise<string> {
  const [investment] = await db
    .insert(investments)
    .values({
      connectionId,
      pluggyInvestmentId: `inv-${crypto.randomUUID()}`,
      name: 'CDB teste',
      type: 'FIXED_INCOME',
      balanceCents,
    })
    .returning({ id: investments.id });
  if (!investment) throw new Error('Fixture: investimento não foi criado');
  return investment.id;
}

export async function insertManualInvestment(
  db: Db,
  overrides: Partial<typeof investments.$inferInsert> = {},
): Promise<string> {
  const [investment] = await db
    .insert(investments)
    .values({
      source: 'manual',
      name: 'Fundo INCO',
      institutionName: 'INCO',
      type: 'MUTUAL_FUND',
      balanceCents: 2_500_000,
      balanceUpdatedOn: '2026-11-10',
      ...overrides,
    })
    .returning({ id: investments.id });
  if (!investment) throw new Error('Fixture: posição manual não foi criada');
  return investment.id;
}

/** Um CDI de 13,65% ao ano, como o Banco Central publica: a taxa de um dia. */
export async function insertDailyCdi(db: Db): Promise<void> {
  await db.insert(marketIndices).values({ code: 'CDI', date: '2026-11-13', percent: 0.050788 });
}

export async function insertAccountSnapshot(
  db: Db,
  accountId: string,
  date: string,
  balanceCents: number,
): Promise<void> {
  await db.insert(balanceSnapshots).values({ accountId, date, balanceCents });
}

export async function insertInvestmentSnapshot(
  db: Db,
  investmentId: string,
  date: string,
  balanceCents: number,
): Promise<void> {
  await db.insert(investmentSnapshots).values({ investmentId, date, balanceCents });
}

export async function archiveConnection(db: Db, connectionId: string, archivedAt: string) {
  await db
    .update(connections)
    .set({ archivedAt: new Date(archivedAt) })
    .where(eq(connections.id, connectionId));
}
