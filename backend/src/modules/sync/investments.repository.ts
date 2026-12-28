import { and, eq, max, ne, notInArray, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { investments, investmentSnapshots } from '../../db/schema.js';
import type { SyncedInvestment } from './sync.types.js';

export class InvestmentsRepository {
  constructor(private readonly db: DbExecutor) {}

  /**
   * Grava ou atualiza pelo id do Pluggy e guarda a foto do dia de cada investimento que veio, inclusive
   * os de saldo zero (resgate total informado pelo Pluggy). Devolve quantos vieram.
   */
  async upsertWithSnapshots(
    connectionId: string,
    syncedInvestments: readonly SyncedInvestment[],
    date: string,
  ): Promise<number> {
    const savedRows = await this.upsert(connectionId, syncedInvestments);
    await this.saveSnapshots(savedRows, date);
    return savedRows.length;
  }

  /** As posições do banco com saldo e o dia da foto mais recente de cada uma. */
  async findFunded(connectionId: string): Promise<FundedPosition[]> {
    return this.db
      .select({
        pluggyInvestmentId: sql<string>`${investments.pluggyInvestmentId}`,
        lastSnapshotDate: max(investmentSnapshots.date),
      })
      .from(investments)
      .leftJoin(investmentSnapshots, eq(investmentSnapshots.investmentId, investments.id))
      .where(and(eq(investments.connectionId, connectionId), ne(investments.balanceCents, 0)))
      .groupBy(investments.id);
  }

  /**
   * O que o banco deixou de devolver numa coleta completa foi resgatado: a posição vai a zero, com
   * a foto do dia, senão o último valor ficaria somando para sempre.
   */
  async zeroVanishedWithSnapshots(
    connectionId: string,
    returnedPluggyIds: readonly string[],
    date: string,
  ): Promise<void> {
    const vanishedRows = await this.zeroVanished(connectionId, returnedPluggyIds);
    await this.saveSnapshots(vanishedRows, date);
  }

  private async upsert(
    connectionId: string,
    syncedInvestments: readonly SyncedInvestment[],
  ): Promise<SnapshotRow[]> {
    if (syncedInvestments.length === 0) return [];
    return this.db
      .insert(investments)
      .values(syncedInvestments.map((investment) => ({ connectionId, ...investment })))
      .onConflictDoUpdate({
        target: investments.pluggyInvestmentId,
        set: {
          name: sql`excluded.name`,
          type: sql`excluded.type`,
          subtype: sql`excluded.subtype`,
          balanceCents: sql`excluded.balance_cents`,
          raw: sql`excluded.raw`,
          updatedAt: sql`now()`,
        },
      })
      .returning({ id: investments.id, balanceCents: investments.balanceCents });
  }

  // Só as posições ainda com saldo: as que já estão em zero não têm o que mudar.
  private async zeroVanished(
    connectionId: string,
    returnedPluggyIds: readonly string[],
  ): Promise<SnapshotRow[]> {
    const belongsToConnection = and(
      eq(investments.connectionId, connectionId),
      sql`${investments.balanceCents} <> 0`,
    );
    return this.db
      .update(investments)
      .set({ balanceCents: 0, updatedAt: sql`now()` })
      .where(
        returnedPluggyIds.length === 0
          ? belongsToConnection
          : and(
              belongsToConnection,
              notInArray(investments.pluggyInvestmentId, [...returnedPluggyIds]),
            ),
      )
      .returning({ id: investments.id, balanceCents: investments.balanceCents });
  }

  private async saveSnapshots(rows: readonly SnapshotRow[], date: string): Promise<void> {
    if (rows.length === 0) return;
    await this.db
      .insert(investmentSnapshots)
      .values(rows.map((row) => ({ investmentId: row.id, date, balanceCents: row.balanceCents })))
      .onConflictDoUpdate({
        target: [investmentSnapshots.investmentId, investmentSnapshots.date],
        set: { balanceCents: sql`excluded.balance_cents` },
      });
  }
}

export interface FundedPosition {
  readonly pluggyInvestmentId: string;
  readonly lastSnapshotDate: string | null;
}

interface SnapshotRow {
  readonly id: string;
  readonly balanceCents: number;
}
