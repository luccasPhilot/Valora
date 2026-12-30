import { and, asc, eq, exists, isNotNull, ne, sql } from 'drizzle-orm';

import type { DbExecutor } from '../../db/database.js';
import { connections, investments, investmentSnapshots } from '../../db/schema.js';
import {
  connectionIsActive,
  investmentIsOfActiveConnection,
} from '../connections/active-connection.js';
import {
  type ContractedRate,
  type ContractedRateColumns,
  toContractedRate,
} from './contracted-rate.js';
import { type InvestmentPosition, investmentSourceSchema } from './investment-groups.js';
import { investmentInstitutionName } from './investment-institution.js';

export interface ManualInvestmentFields {
  readonly name: string;
  readonly institutionName: string;
  readonly type: string;
  readonly balanceCents: number;
  // Opcionais: nulo é "não informado", e na edição tira o que estava salvo.
  readonly appliedCents?: number | null;
  readonly contractedRate?: ContractedRate | null;
  readonly dueDate?: string | null;
}

export interface InvestmentRecord {
  readonly id: string;
  readonly source: 'open_finance' | 'manual';
}

export interface ManualInvestmentRecord extends Required<ManualInvestmentFields> {
  readonly id: string;
  readonly balanceUpdatedOn: string | null;
}

type ManualPositionValue = Pick<ManualInvestmentRecord, 'id' | 'balanceCents' | 'appliedCents'>;

/** Banco que deixou de mandar investimentos com saldo; os valores são os de `valuesDate`. */
export interface HeldConnection {
  readonly connectionId: string;
  readonly institutionName: string;
  /** `AAAA-MM-DD`. */
  readonly valuesDate: string;
}

const manualInvestmentColumns = {
  id: investments.id,
  name: investments.name,
  institutionName: sql<string>`${investments.institutionName}`,
  type: investments.type,
  balanceCents: investments.balanceCents,
  balanceUpdatedOn: investments.balanceUpdatedOn,
  appliedCents: investments.appliedCents,
  indexer: investments.indexer,
  indexerPercent: investments.indexerPercent,
  fixedAnnualPercent: investments.fixedAnnualPercent,
  dueDate: investments.dueDate,
};

const NO_RATE: ContractedRateColumns = {
  indexer: null,
  indexerPercent: null,
  fixedAnnualPercent: null,
};

// Com o valor aplicado, a foto de uma posição resgatada pareceria uma perda de 100%.
const REDEEMED_SNAPSHOT = { balanceCents: 0, appliedCents: null, grossCents: 0, unitPrice: null };

function withContractedRate<Row extends ContractedRateColumns>({
  indexer,
  indexerPercent,
  fixedAnnualPercent,
  ...row
}: Row) {
  return {
    ...row,
    contractedRate: toContractedRate({ indexer, indexerPercent, fixedAnnualPercent }),
  };
}

// A taxa é trocada inteira: as três colunas vão juntas, ou nenhuma muda.
function toManualColumns<Fields extends Partial<ManualInvestmentFields>>({
  contractedRate,
  ...fields
}: Fields) {
  return { ...fields, ...(contractedRate === undefined ? {} : (contractedRate ?? NO_RATE)) };
}

export class InvestmentsRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Posições de bancos ativos e todas as manuais, inclusive as zeradas (a lista só as conta). */
  async findActivePositions(): Promise<InvestmentPosition[]> {
    const rows = await this.db
      .select({
        id: investments.id,
        name: investments.name,
        type: investments.type,
        subtype: investments.subtype,
        balanceCents: investments.balanceCents,
        institutionName: investmentInstitutionName,
        source: investments.source,
        balanceUpdatedOn: investments.balanceUpdatedOn,
        indexer: investments.indexer,
        indexerPercent: investments.indexerPercent,
        fixedAnnualPercent: investments.fixedAnnualPercent,
        lastTwelveMonthsPercent: investments.lastTwelveMonthsPercent,
        appliedCents: investments.appliedCents,
        grossCents: investments.grossCents,
        incomeTaxCents: investments.incomeTaxCents,
        iofCents: investments.iofCents,
        purchaseDate: investments.purchaseDate,
        dueDate: investments.dueDate,
        issuerName: investments.issuerName,
        paysCoupon: investments.paysCoupon,
      })
      .from(investments)
      .leftJoin(connections, eq(connections.id, investments.connectionId))
      .where(investmentIsOfActiveConnection);
    return rows.map((row) => ({
      ...withContractedRate(row),
      source: investmentSourceSchema.parse(row.source),
    }));
  }

  /** Bancos ativos com valores mantidos e posição com saldo. */
  async findHeldConnections(): Promise<HeldConnection[]> {
    const fundedPosition = this.db
      .select({ id: investments.id })
      .from(investments)
      .where(and(eq(investments.connectionId, connections.id), ne(investments.balanceCents, 0)));
    return this.db
      .select({
        connectionId: connections.id,
        institutionName: connections.institutionName,
        valuesDate: sql<string>`${connections.investmentsHeldFrom}`,
      })
      .from(connections)
      .where(
        and(connectionIsActive, isNotNull(connections.investmentsHeldFrom), exists(fundedPosition)),
      )
      .orderBy(asc(connections.institutionName), asc(connections.id));
  }

  async isActiveConnection(connectionId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: connections.id })
      .from(connections)
      .where(and(eq(connections.id, connectionId), connectionIsActive));
    return row !== undefined;
  }

  /**
   * Zera as posições mantidas do banco, com a foto de `today`, e limpa a marca. Devolve `false`, sem
   * mudar nada, se o banco não tem valores mantidos. A conexão é gravada primeiro: se uma
   * sincronização estiver no meio, esta espera e confere a marca de novo.
   */
  async redeemHeld(connectionId: string, today: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const released = await tx
        .update(connections)
        .set({ investmentsHeldFrom: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(connections.id, connectionId),
            connectionIsActive,
            isNotNull(connections.investmentsHeldFrom),
          ),
        )
        .returning({ id: connections.id });
      if (released.length === 0) return false;
      const redeemed = await tx
        .update(investments)
        .set({ balanceCents: 0, updatedAt: sql`now()` })
        .where(and(eq(investments.connectionId, connectionId), ne(investments.balanceCents, 0)))
        .returning({ id: investments.id });
      await this.saveZeroSnapshots(tx, redeemed, today);
      return true;
    });
  }

  async findById(id: string): Promise<InvestmentRecord | null> {
    const [row] = await this.db
      .select({ id: investments.id, source: investments.source })
      .from(investments)
      .where(eq(investments.id, id));
    return row ? { id: row.id, source: investmentSourceSchema.parse(row.source) } : null;
  }

  /** Cria a posição manual e grava a foto de `today` na mesma transação. */
  async createManual(
    fields: ManualInvestmentFields,
    today: string,
  ): Promise<ManualInvestmentRecord> {
    return this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(investments)
        .values({ ...toManualColumns(fields), source: 'manual', balanceUpdatedOn: today })
        .returning(manualInvestmentColumns);
      if (!created) throw new Error('Insert da posição manual não devolveu a linha criada');
      await this.saveManualSnapshot(tx, created, today);
      return withContractedRate(created);
    });
  }

  /**
   * Atualiza a posição manual. Só quando o valor vem no pedido a data do último valor e a foto de
   * `today` mudam. Devolve `null` se a posição não existe mais.
   */
  async updateManual(
    id: string,
    changes: Partial<ManualInvestmentFields>,
    today: string,
  ): Promise<ManualInvestmentRecord | null> {
    return this.db.transaction(async (tx) => {
      const valueChange = changes.balanceCents === undefined ? {} : { balanceUpdatedOn: today };
      const [updated] = await tx
        .update(investments)
        .set({ ...toManualColumns(changes), ...valueChange, updatedAt: sql`now()` })
        .where(eq(investments.id, id))
        .returning(manualInvestmentColumns);
      if (!updated) return null;
      if (changes.balanceCents !== undefined) await this.saveManualSnapshot(tx, updated, today);
      return withContractedRate(updated);
    });
  }

  /** As fotos e os vínculos de metas saem em cascata. */
  async deleteManual(id: string): Promise<void> {
    await this.db.delete(investments).where(eq(investments.id, id));
  }

  /**
   * Foto de `date` de todas as posições manuais, com o saldo atual (inclusive as zeradas, que ficam
   * sem o valor aplicado). O bruto e o preço unitário só existem nas posições dos bancos.
   */
  async saveManualSnapshots(date: string): Promise<number> {
    const snapshots = await this.db
      .insert(investmentSnapshots)
      .select(
        this.db
          .select({
            investmentId: investments.id,
            date: sql<string>`${date}::date`.as('date'),
            balanceCents: investments.balanceCents,
            appliedCents: sql<number | null>`
              case when ${investments.balanceCents} <> 0 then ${investments.appliedCents} end
            `.as('applied_cents'),
            grossCents: sql<null>`null::bigint`.as('gross_cents'),
            unitPrice: sql<null>`null::numeric`.as('unit_price'),
          })
          .from(investments)
          .where(eq(investments.source, 'manual')),
      )
      .onConflictDoUpdate({
        target: [investmentSnapshots.investmentId, investmentSnapshots.date],
        set: {
          balanceCents: sql`excluded.balance_cents`,
          appliedCents: sql`excluded.applied_cents`,
        },
      })
      .returning({ investmentId: investmentSnapshots.investmentId });
    return snapshots.length;
  }

  private async saveZeroSnapshots(
    executor: DbExecutor,
    positions: readonly { readonly id: string }[],
    date: string,
  ): Promise<void> {
    if (positions.length === 0) return;
    await executor
      .insert(investmentSnapshots)
      .values(positions.map(({ id }) => ({ investmentId: id, date, ...REDEEMED_SNAPSHOT })))
      .onConflictDoUpdate({
        target: [investmentSnapshots.investmentId, investmentSnapshots.date],
        set: REDEEMED_SNAPSHOT,
      });
  }

  private async saveManualSnapshot(
    executor: DbExecutor,
    { id, balanceCents, appliedCents }: ManualPositionValue,
    date: string,
  ): Promise<void> {
    const values = { balanceCents, appliedCents: balanceCents === 0 ? null : appliedCents };
    await executor
      .insert(investmentSnapshots)
      .values({ investmentId: id, date, ...values })
      .onConflictDoUpdate({
        target: [investmentSnapshots.investmentId, investmentSnapshots.date],
        set: values,
      });
  }
}
