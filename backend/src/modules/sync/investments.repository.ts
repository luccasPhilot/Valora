import { eq, inArray, max, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { investments, investmentSnapshots } from '../../db/schema.js';
import type { StoredPosition } from './investments-plan.js';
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
  // O que é gravado veio do banco: deixa de ser um valor mantido.
  heldFrom: null,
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

  /** Todas as posições do banco, inclusive as zeradas: uma que já existe não é nova. */
  async findStored(connectionId: string): Promise<StoredPosition[]> {
    return this.db
      .select({
        id: investments.id,
        // Toda posição do Open Finance tem o id do Pluggy (`investments_source_shape_check`).
        pluggyInvestmentId: sql<string>`${investments.pluggyInvestmentId}`,
        name: investments.name,
        type: investments.type,
        subtype: investments.subtype,
        purchaseDate: investments.purchaseDate,
        dueDate: investments.dueDate,
        balanceCents: investments.balanceCents,
        heldFrom: investments.heldFrom,
      })
      .from(investments)
      .where(eq(investments.connectionId, connectionId));
  }

  /** Marca as posições como mantidas desde a última foto de cada uma. Os valores não mudam. */
  async hold(ids: readonly string[], today: string): Promise<void> {
    if (ids.length === 0) return;
    const lastSnapshotDate = this.db
      .select({ date: max(investmentSnapshots.date) })
      .from(investmentSnapshots)
      .where(eq(investmentSnapshots.investmentId, investments.id));
    await this.db
      .update(investments)
      .set({
        heldFrom: sql`coalesce((${lastSnapshotDate}), ${today}::date)`,
        updatedAt: sql`now()`,
      })
      .where(inArray(investments.id, [...ids]));
  }

  /** O que foi resgatado vai a zero, com a foto do dia, senão o último valor somaria para sempre. */
  async zeroWithSnapshots(ids: readonly string[], date: string): Promise<void> {
    if (ids.length === 0) return;
    await this.db
      .update(investments)
      .set({ balanceCents: 0, heldFrom: null, updatedAt: sql`now()` })
      .where(inArray(investments.id, [...ids]));
    await this.saveSnapshots(
      ids.map((id) => ({ id, ...VANISHED_SNAPSHOT })),
      date,
    );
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

interface SnapshotRow {
  readonly id: string;
  readonly balanceCents: number;
  readonly appliedCents: number | null;
  readonly grossCents: number | null;
  readonly unitPrice: number | null;
}
