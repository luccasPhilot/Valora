import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { categories, transactions } from '../../db/schema.js';
import type { AutoReviewCandidate, KnownTransaction } from './auto-review.js';

export class AutoReviewRepository {
  constructor(private readonly db: DbExecutor) {}

  /** As recém-inseridas que ainda estão para revisar (a postada pode ter herdado a sua revisão). */
  async findCandidates(insertedIds: readonly string[]): Promise<AutoReviewCandidate[]> {
    if (insertedIds.length === 0) return [];
    return this.db
      .select({
        id: transactions.id,
        descriptionNormalized: transactions.descriptionNormalized,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categorySource: transactions.categorySource,
        possibleDuplicateOfId: transactions.possibleDuplicateOfId,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(inArray(transactions.id, [...insertedIds]), isNull(transactions.reviewedAt)));
  }

  /** Histórico das descrições, sem as inseridas agora: iguais que chegam juntas não se validam. */
  async findHistory(
    descriptions: readonly string[],
    insertedIds: readonly string[],
  ): Promise<KnownTransaction[]> {
    if (descriptions.length === 0) return [];
    const isReviewed = sql<boolean>`${isNotNull(transactions.reviewedAt)}`;
    return this.db
      .selectDistinct({
        descriptionNormalized: transactions.descriptionNormalized,
        categoryId: transactions.categoryId,
        isReviewed,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.source, 'open_finance'),
          inArray(transactions.descriptionNormalized, [...descriptions]),
          sql`${transactions.id} <> all(${sql.param([...insertedIds])}::uuid[])`,
        ),
      );
  }

  async markAutoReviewed(transactionIds: readonly string[]): Promise<void> {
    if (transactionIds.length === 0) return;
    await this.db
      .update(transactions)
      .set({ reviewedAt: sql`now()`, isAutoReviewed: true })
      .where(and(inArray(transactions.id, [...transactionIds]), isNull(transactions.reviewedAt)));
  }
}
