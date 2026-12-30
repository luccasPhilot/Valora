import { and, eq, max, ne, notInArray, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { investments, investmentSnapshots } from '../../db/schema.js';
import type { SyncedInvestment } from './sync.types.js';

/** O que a resposta do banco troca numa posição já gravada. */
const UPDATED_FROM_BANK = {
  name: sql`excluded.name`,
  type: sql`excluded.type`,
  subtype: sql`excluded.subtype`,
  balanceCents: sql`excluded.balance_cents`,
  appliedCents: sql`excluded.applied_cents`,
  grossCents: sql`excluded.gross_cents`,
  incomeTaxCents: sql`excluded.income_tax_cents`,
  iofCents: sql`excluded.iof_cents`,
  indexer: sql`excluded.indexer`,
  indexerPercent: sql`excluded.indexer_percent`,
  fixedAnnualPercent: sql`excluded.fixed_annual_percent`,
  lastTwelveMonthsPercent: sql`excluded.last_twelve_months_percent`,
  purchaseDate: sql`excluded.purchase_date`,
  dueDate: sql`excluded.due_date`,
  issuerName: sql`excluded.issuer_name`,
  paysCoupon: sql`excluded.pays_coupon`,
  raw: sql`excluded.raw`,
  updatedAt: sql`now()`,
};

// Com o valor aplicado, a foto de uma posição que sumiu pareceria uma perda de 100%.
const VANISHED_SNAPSHOT = { balanceCents: 0, grossCents: 0, appliedCents: null, unitPrice: null };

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
    const unitPrices = new Map(
      syncedInvestments.map(({ pluggyInvestmentId, unitPrice }) => [pluggyInvestmentId, unitPrice]),
    );
    const snapshots = savedRows.map(({ pluggyInvestmentId, ...row }) => ({
      ...row,
      unitPrice: unitPrices.get(pluggyInvestmentId ?? '') ?? null,
    }));
    await this.saveSnapshots(snapshots, date);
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
    const snapshots = vanishedRows.map(({ id }) => ({ id, ...VANISHED_SNAPSHOT }));
    await this.saveSnapshots(snapshots, date);
  }

  private async upsert(connectionId: string, syncedInvestments: readonly SyncedInvestment[]) {
    if (syncedInvestments.length === 0) return [];
    return this.db
      .insert(investments)
      .values(
        syncedInvestments.map(({ unitPrice: _unitPrice, ...columns }) => ({
          connectionId,
          ...columns,
        })),
      )
      .onConflictDoUpdate({ target: investments.pluggyInvestmentId, set: UPDATED_FROM_BANK })
      .returning({
        id: investments.id,
        pluggyInvestmentId: investments.pluggyInvestmentId,
        balanceCents: investments.balanceCents,
        appliedCents: investments.appliedCents,
        grossCents: investments.grossCents,
      });
  }

  // Só as posições ainda com saldo: as que já estão em zero não têm o que mudar.
  private async zeroVanished(
    connectionId: string,
    returnedPluggyIds: readonly string[],
  ): Promise<{ readonly id: string }[]> {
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
      .returning({ id: investments.id });
  }

  private async saveSnapshots(rows: readonly SnapshotRow[], date: string): Promise<void> {
    if (rows.length === 0) return;
    await this.db
      .insert(investmentSnapshots)
      .values(rows.map(({ id, ...position }) => ({ investmentId: id, date, ...position })))
      .onConflictDoUpdate({
        target: [investmentSnapshots.investmentId, investmentSnapshots.date],
        set: {
          balanceCents: sql`excluded.balance_cents`,
          appliedCents: sql`excluded.applied_cents`,
          grossCents: sql`excluded.gross_cents`,
          unitPrice: sql`excluded.unit_price`,
        },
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
  readonly appliedCents: number | null;
  readonly grossCents: number | null;
  readonly unitPrice: number | null;
}
