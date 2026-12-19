import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  accounts,
  categoryRules,
  pluggyCategoryMappings,
  transactions,
} from '../../src/db/schema.js';
import type { PluggyItemFixture } from '../helpers/fake-pluggy-sdk.js';
import { insertCategory, insertCategoryOfKind, transactionValues } from './fixtures.js';
import {
  buildSyncHarness,
  findTransaction,
  fixtureOf,
  runSync,
  type SyncHarness,
  withoutTransaction,
} from './sync-harness.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

const CARD_ACCOUNT_ID = 'acc-3';
const PLUGGY_CATEGORY = 'Categoria do teste';
const DESCRIPTION = 'Padaria Sol';
const NEW_ID = 'tx-new';

let harness: SyncHarness;
let card: PluggyItemFixture;
let categoryId: string;

beforeEach(async () => {
  const database = connectTestDatabase();
  await truncateAllTables(database);
  harness = buildSyncHarness({ database });
  card = fixtureOf(harness.fixtures, 'item-2');
  harness.clock.now = new Date('2026-11-10T15:00:00.000Z');
  // A primeira sincronização cria as contas; o que chega depois é o que se testa.
  await runSync(harness.syncService);
  categoryId = await insertCategory(database.db);
  await mapPluggyCategoryTo(categoryId);
});

afterEach(async () => {
  await harness.app.close();
});

async function mapPluggyCategoryTo(mappedCategoryId: string): Promise<void> {
  await harness.database.db
    .insert(pluggyCategoryMappings)
    .values({ pluggyCategory: PLUGGY_CATEGORY, categoryId: mappedCategoryId })
    .onConflictDoUpdate({
      target: pluggyCategoryMappings.pluggyCategory,
      set: { categoryId: mappedCategoryId },
    });
}

function addTransaction(id: string, status: 'PENDING' | 'POSTED' = 'POSTED'): void {
  const [template] = card.transactions.filter((tx) => tx.accountId === CARD_ACCOUNT_ID);
  if (!template) throw new Error('Teste: cartão sem transação nas fixtures');
  card.transactions.push({
    ...structuredClone(template),
    id,
    date: '2026-11-10T15:00:00.000Z',
    description: DESCRIPTION,
    category: PLUGGY_CATEGORY,
    type: 'DEBIT',
    amount: 89.9,
    amountInAccountCurrency: null,
    status,
    creditCardMetadata: null,
  });
}

async function insertKnown(
  overrides: Partial<typeof transactions.$inferInsert> = {},
): Promise<void> {
  const [account] = await harness.database.db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.pluggyAccountId, CARD_ACCOUNT_ID));
  if (!account) throw new Error('Teste: cartão não foi gravado');
  await harness.database.db.insert(transactions).values(
    transactionValues(account.id, {
      pluggyTransactionId: 'tx-known',
      date: '2026-10-05',
      description: DESCRIPTION,
      descriptionNormalized: 'PADARIA SOL',
      pluggyCategory: PLUGGY_CATEGORY,
      categoryId,
      categorySource: 'user',
      reviewedAt: new Date('2026-10-06T12:00:00.000Z'),
      ...overrides,
    }),
  );
}

async function reviewOf(pluggyTransactionId: string) {
  const row = await findTransaction(harness.database, pluggyTransactionId);
  return row && { isReviewed: row.reviewedAt !== null, isAutoReviewed: row.isAutoReviewed };
}

const AUTO_REVIEWED = { isReviewed: true, isAutoReviewed: true };
const TO_REVIEW = { isReviewed: false, isAutoReviewed: false };

describe('revisão automática na sincronização', () => {
  it('should_auto_review_when_a_user_rule_decided_the_category', async () => {
    // Arrange
    await harness.database.db
      .insert(categoryRules)
      .values({ pattern: 'PADARIA SOL', matchType: 'equals', categoryId });
    addTransaction(NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(AUTO_REVIEWED);
  });

  it('should_auto_review_when_the_description_is_known_with_the_same_category', async () => {
    // Arrange
    await insertKnown();
    addTransaction(NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(AUTO_REVIEWED);
  });

  it('should_leave_to_review_when_the_description_had_another_category', async () => {
    // Arrange
    await insertKnown({ categoryId: await insertCategory(harness.database.db) });
    addTransaction(NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(TO_REVIEW);
  });

  it('should_leave_to_review_when_only_a_manual_transaction_has_the_description', async () => {
    // Arrange
    await insertKnown({ source: 'manual', pluggyTransactionId: null, amountCents: -100 });
    addTransaction(NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(TO_REVIEW);
  });

  it('should_leave_both_to_review_when_a_new_description_arrives_twice_together', async () => {
    // Arrange
    addTransaction('tx-first');
    addTransaction('tx-second');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect([await reviewOf('tx-first'), await reviewOf('tx-second')]).toEqual([
      TO_REVIEW,
      TO_REVIEW,
    ]);
  });

  it('should_leave_to_review_when_the_known_category_is_pix', async () => {
    // Arrange
    categoryId = await insertCategoryOfKind(harness.database.db, 'expense', 'PIX');
    await mapPluggyCategoryTo(categoryId);
    await insertKnown();
    addTransaction(NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(TO_REVIEW);
  });

  it('should_not_touch_a_transaction_that_was_already_in_the_inbox', async () => {
    // Arrange: chegou como descrição nova; a conhecida e revisada só aparece depois.
    addTransaction(NEW_ID);
    await runSync(harness.syncService);
    await insertKnown();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toEqual(TO_REVIEW);
  });

  it('should_delete_the_pending_at_once_when_it_was_only_auto_reviewed', async () => {
    // Arrange
    await insertKnown();
    addTransaction(NEW_ID, 'PENDING');
    await runSync(harness.syncService);
    withoutTransaction(card, NEW_ID);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf(NEW_ID)).toBeUndefined();
  });

  it('should_evaluate_the_posted_on_its_own_when_an_auto_reviewed_pending_is_replaced', async () => {
    // Arrange: entre a pendente e a postada, a conhecida passa a ter outra categoria.
    await insertKnown();
    addTransaction(NEW_ID, 'PENDING');
    await runSync(harness.syncService);
    await harness.database.db
      .update(transactions)
      .set({ categoryId: await insertCategory(harness.database.db) })
      .where(eq(transactions.pluggyTransactionId, 'tx-known'));
    withoutTransaction(card, NEW_ID);
    addTransaction('tx-posted');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await reviewOf('tx-posted')).toEqual(TO_REVIEW);
  });
});
