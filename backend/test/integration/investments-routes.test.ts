import { eq, isNotNull } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { investments, investmentSnapshots } from '../../src/db/schema.js';
import { todayInSaoPaulo } from '../../src/shared/dates.js';
import { buildTestApp, type TestApp } from '../helpers/test-app.js';
import {
  archiveConnection,
  insertConnection,
  insertInvestmentSnapshot,
  insertInvestmentWith,
} from './fixtures.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

/** Sem taxa nem valor aplicado guardados, a carteira não tem o que calcular. */
const NO_RETURNS = { annualRate: null, gain: null };

let testApp: TestApp;
let database: ReturnType<typeof connectTestDatabase>;

beforeEach(async () => {
  database = connectTestDatabase();
  await truncateAllTables(database);
  testApp = buildTestApp(database);
});

afterEach(async () => {
  await testApp.app.close();
});

async function getInvestments() {
  const response = await testApp.app.inject({ method: 'GET', url: '/api/v1/investments' });
  return { status: response.statusCode, body: response.json() };
}

async function insertInvestment(
  connectionId: string,
  overrides: Partial<typeof investments.$inferInsert> = {},
): Promise<void> {
  await database.db.insert(investments).values({
    connectionId,
    pluggyInvestmentId: `inv-${crypto.randomUUID()}`,
    name: 'CDB teste',
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    balanceCents: 100000,
    raw: { secret: 'não pode sair' },
    ...overrides,
  });
}

describe('GET /api/v1/investments', () => {
  it('should_group_positions_by_type_with_totals_when_banks_are_active', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
    await insertInvestment(connectionId, { name: 'CDB', balanceCents: 100000 });
    await insertInvestment(connectionId, {
      name: 'Tesouro',
      subtype: 'TREASURY',
      balanceCents: 50000,
    });
    await insertInvestment(connectionId, {
      name: 'Fundo',
      type: 'MUTUAL_FUND',
      subtype: null,
      balanceCents: 50000,
    });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect({
      totals: body.totals,
      groups: body.groups.map((group: { type: string; totalCents: number; percent: number }) => [
        group.type,
        group.totalCents,
        group.percent,
      ]),
    }).toEqual({
      totals: { totalCents: 200000, positionsCount: 3, closedCount: 0, ...NO_RETURNS },
      groups: [
        ['FIXED_INCOME', 150000, 75],
        ['MUTUAL_FUND', 50000, 25],
      ],
    });
  });

  it('should_leave_archived_banks_out_of_the_list_and_the_total_when_a_bank_is_archived', async () => {
    // Arrange
    const active = await insertConnection(database.db);
    const archived = await insertConnection(database.db, { archivedAt: new Date() });
    await insertInvestment(active, { balanceCents: 100000 });
    await insertInvestment(archived, { balanceCents: 900000 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.totals).toEqual({
      totalCents: 100000,
      positionsCount: 1,
      closedCount: 0,
      ...NO_RETURNS,
    });
  });

  it('should_count_zero_positions_as_closed_when_a_cdb_was_redeemed', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertInvestment(connectionId, { balanceCents: 100000 });
    await insertInvestment(connectionId, { balanceCents: 0 });
    await insertInvestment(connectionId, { balanceCents: 0 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.totals).toEqual({
      totalCents: 100000,
      positionsCount: 1,
      closedCount: 2,
      ...NO_RETURNS,
    });
  });

  it('should_order_groups_and_items_by_size_when_there_are_several', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertInvestment(connectionId, { name: 'Pequeno', balanceCents: 1000 });
    await insertInvestment(connectionId, { name: 'Grande', balanceCents: 9000 });
    await insertInvestment(connectionId, { name: 'Ação', type: 'EQUITY', balanceCents: 5000 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(
      body.groups.map((group: { type: string; items: { name: string }[] }) => [
        group.type,
        group.items.map(({ name }) => name),
      ]),
    ).toEqual([
      ['FIXED_INCOME', ['Grande', 'Pequeno']],
      ['EQUITY', ['Ação']],
    ]);
  });

  it('should_return_zero_totals_and_no_groups_when_there_are_no_investments', async () => {
    // Arrange: banco vazio
    // Act
    const { status, body } = await getInvestments();
    // Assert
    expect({ status, body }).toEqual({
      status: 200,
      body: {
        totals: { totalCents: 0, positionsCount: 0, closedCount: 0, ...NO_RETURNS },
        marketRates: { cdi: null, ipca: null },
        groups: [],
        heldConnections: [],
      },
    });
  });

  it('should_expose_only_dto_fields_when_the_row_has_raw_and_pluggy_id', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
    await insertInvestment(connectionId, { name: 'CDB', balanceCents: 100000 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(Object.keys(body.groups[0].items[0]).sort()).toEqual([
      'annualRatePercent',
      'appliedCents',
      'balanceCents',
      'balanceUpdatedOn',
      'contractedRate',
      'dueDate',
      'gain',
      'grossCents',
      'id',
      'incomeTaxCents',
      'institutionName',
      'iofCents',
      'issuerName',
      'lastTwelveMonths',
      'name',
      'paysCoupon',
      'percent',
      'purchaseDate',
      'source',
      'subtype',
    ]);
  });
});

describe('bancos com valores mantidos', () => {
  const HELD_FROM = '2026-12-19';
  const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

  async function insertHeldPosition(
    connectionId: string,
    balanceCents: number,
    heldFrom = HELD_FROM,
  ): Promise<string> {
    const investmentId = await insertInvestmentWith(database.db, connectionId, balanceCents);
    await database.db.update(investments).set({ heldFrom }).where(eq(investments.id, investmentId));
    return investmentId;
  }

  async function confirmRedemption(connectionId: string) {
    const response = await testApp.app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/investments-redemption`,
    });
    return { status: response.statusCode, body: response.body };
  }

  async function balanceOf(investmentId: string): Promise<number | undefined> {
    const [row] = await database.db
      .select()
      .from(investments)
      .where(eq(investments.id, investmentId));
    return row?.balanceCents;
  }

  it('should_list_the_held_bank_with_the_oldest_day_and_keep_every_position_in_the_total', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db, { institutionName: 'Inter' });
    await insertHeldPosition(connectionId, 200000, '2026-12-22');
    await insertHeldPosition(connectionId, 300000);
    await insertInvestmentWith(database.db, connectionId, 50000);
    // Act
    const { body } = await getInvestments();
    // Assert
    expect({ held: body.heldConnections, total: body.totals.totalCents }).toEqual({
      held: [{ connectionId, institutionName: 'Inter', positionsCount: 2, valuesDate: HELD_FROM }],
      total: 550000,
    });
  });

  it('should_return_no_held_banks_when_every_bank_sent_its_investments', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertInvestmentWith(database.db, connectionId, 500000);
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.heldConnections).toEqual([]);
  });

  it('should_leave_the_held_bank_out_when_it_is_archived', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertHeldPosition(connectionId, 500000);
    await archiveConnection(database.db, connectionId, '2026-12-20T12:00:00Z');
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.heldConnections).toEqual([]);
  });

  it('should_zero_only_the_held_positions_of_the_bank_when_the_redemption_is_confirmed', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db, { institutionName: 'Inter' });
    const otherBankId = await insertConnection(database.db, { institutionName: 'Santander' });
    const redeemedId = await insertHeldPosition(connectionId, 500000);
    const newId = await insertInvestmentWith(database.db, connectionId, 70000);
    const otherId = await insertHeldPosition(otherBankId, 300000);
    await insertInvestmentSnapshot(database.db, redeemedId, HELD_FROM, 500000);
    // Act
    const { status } = await confirmRedemption(connectionId);
    // Assert
    const snapshots = await database.db
      .select({
        date: investmentSnapshots.date,
        balanceCents: investmentSnapshots.balanceCents,
        appliedCents: investmentSnapshots.appliedCents,
        grossCents: investmentSnapshots.grossCents,
      })
      .from(investmentSnapshots)
      .orderBy(investmentSnapshots.date);
    const stillHeld = await database.db
      .select({ id: investments.id })
      .from(investments)
      .where(isNotNull(investments.heldFrom));
    expect({
      status,
      redeemed: await balanceOf(redeemedId),
      new: await balanceOf(newId),
      other: await balanceOf(otherId),
      stillHeld,
      snapshots,
    }).toEqual({
      status: 204,
      redeemed: 0,
      new: 70000,
      other: 300000,
      stillHeld: [{ id: otherId }],
      snapshots: [
        { date: HELD_FROM, balanceCents: 500000, appliedCents: null, grossCents: null },
        {
          date: todayInSaoPaulo(new Date()),
          balanceCents: 0,
          appliedCents: null,
          grossCents: 0,
        },
      ],
    });
  });

  it('should_answer_conflict_and_change_nothing_when_the_bank_already_came_back', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    const investmentId = await insertInvestmentWith(database.db, connectionId, 500000);
    // Act
    const { status, body } = await confirmRedemption(connectionId);
    // Assert
    expect({
      status,
      code: JSON.parse(body).error.code,
      balance: await balanceOf(investmentId),
    }).toEqual({ status: 409, code: 'CONFLICT', balance: 500000 });
  });

  it('should_answer_not_found_when_the_connection_does_not_exist', async () => {
    // Arrange
    // Act
    const { status } = await confirmRedemption(UNKNOWN_ID);
    // Assert
    expect(status).toBe(404);
  });

  it('should_answer_not_found_when_the_connection_is_archived', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    const investmentId = await insertHeldPosition(connectionId, 500000);
    await archiveConnection(database.db, connectionId, '2026-12-20T12:00:00Z');
    // Act
    const { status } = await confirmRedemption(connectionId);
    // Assert
    expect({ status, balance: await balanceOf(investmentId) }).toEqual({
      status: 404,
      balance: 500000,
    });
  });
});
