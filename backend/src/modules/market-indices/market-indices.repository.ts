import { asc, eq, gte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Db } from '../../db/database.js';
import { marketIndices } from '../../db/schema.js';
import type {
  MarketIndexCode,
  MarketIndexEntry,
  MarketIndexSeries,
} from './market-indices.types.js';

export class MarketIndicesRepository {
  constructor(private readonly db: Db) {}

  /** Grava pela data: buscar os mesmos dias de novo corrige o valor em vez de duplicar. */
  async save(code: MarketIndexCode, entries: readonly MarketIndexEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.db
      .insert(marketIndices)
      .values(entries.map(({ date, percent }) => ({ code, date, percent })))
      .onConflictDoUpdate({
        target: [marketIndices.code, marketIndices.date],
        set: { percent: sql`excluded.percent` },
      });
  }

  /**
   * O que as taxas de 12 meses usam: cada série até 13 meses antes do próprio último dia, e não de
   * hoje, para um índice parado continuar valendo com a data dele.
   */
  async findRecentSeries(): Promise<MarketIndexSeries> {
    const latest = alias(marketIndices, 'latest');
    const oldestUsedDay = this.db
      .select({ day: sql`max(${latest.date}) - interval '13 months'` })
      .from(latest)
      .where(eq(latest.code, marketIndices.code));
    const rows = await this.db
      .select()
      .from(marketIndices)
      .where(gte(marketIndices.date, sql`(${oldestUsedDay})`))
      .orderBy(asc(marketIndices.date));
    const seriesOf = (code: MarketIndexCode): MarketIndexEntry[] =>
      rows.filter((row) => row.code === code).map(({ date, percent }) => ({ date, percent }));
    return { CDI: seriesOf('CDI'), SELIC: seriesOf('SELIC'), IPCA: seriesOf('IPCA') };
  }
}
