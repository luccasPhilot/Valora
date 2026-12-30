import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { investments } from '../../src/db/schema.js';
import { buildTestApp, type TestApp } from '../helpers/test-app.js';
import { insertConnection, insertDailyCdi, insertManualInvestment } from './fixtures.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

// 10h em São Paulo, 15 de novembro de 2026.
const NOW = new Date('2026-11-15T13:00:00Z');

let testApp: TestApp;
let database: ReturnType<typeof connectTestDatabase>;

beforeEach(async () => {
  database = connectTestDatabase();
  await truncateAllTables(database);
  testApp = buildTestApp(database, { now: () => NOW });
});

afterEach(async () => {
  await testApp.app.close();
});

async function getInvestments() {
  const response = await testApp.app.inject({ method: 'GET', url: '/api/v1/investments' });
  return { status: response.statusCode, body: response.json() };
}

async function insertCdb(
  connectionId: string,
  overrides: Partial<typeof investments.$inferInsert> = {},
): Promise<void> {
  await database.db.insert(investments).values({
    connectionId,
    pluggyInvestmentId: `inv-${crypto.randomUUID()}`,
    name: 'CDB teste',
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    balanceCents: 990_000,
    appliedCents: 900_000,
    indexer: 'CDI',
    indexerPercent: 108,
    ...overrides,
  });
}

describe('GET /api/v1/investments — rentabilidade', () => {
  it('should_return_the_rate_the_gain_and_the_statement_when_the_bank_sent_everything', async () => {
    // Arrange
    await insertDailyCdi(database.db);
    const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
    await insertCdb(connectionId, {
      grossCents: 1_010_000,
      incomeTaxCents: 20_000,
      iofCents: 0,
      purchaseDate: '2026-01-15',
      dueDate: '2029-09-17',
      issuerName: 'Banco Exemplo S.A.',
      paysCoupon: false,
      raw: { secret: 'não pode sair' },
    });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.groups[0].items[0]).toEqual({
      id: expect.any(String),
      name: 'CDB teste',
      subtype: 'CDB',
      balanceCents: 990_000,
      percent: 100,
      institutionName: 'Banco A',
      source: 'open_finance',
      balanceUpdatedOn: null,
      contractedRate: { indexer: 'CDI', indexerPercent: 108, fixedAnnualPercent: null },
      annualRatePercent: 14.82,
      lastTwelveMonths: null,
      appliedCents: 900_000,
      gain: { cents: 90_000, percent: 10 },
      grossCents: 1_010_000,
      incomeTaxCents: 20_000,
      iofCents: 0,
      purchaseDate: '2026-01-15',
      dueDate: '2029-09-17',
      issuerName: 'Banco Exemplo S.A.',
      paysCoupon: false,
    });
  });

  it('should_return_null_in_what_the_user_did_not_type_when_the_position_is_manual', async () => {
    // Arrange
    await insertManualInvestment(database.db, {
      fixedAnnualPercent: 15,
      dueDate: '2028-03-15',
    });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.groups[0].items[0]).toMatchObject({
      source: 'manual',
      contractedRate: { indexer: null, indexerPercent: null, fixedAnnualPercent: 15 },
      annualRatePercent: 15,
      dueDate: '2028-03-15',
      appliedCents: null,
      gain: null,
      grossCents: null,
      incomeTaxCents: null,
      iofCents: null,
      purchaseDate: null,
      issuerName: null,
      paysCoupon: null,
    });
  });

  it('should_return_only_the_past_return_when_the_position_is_an_open_finance_fund', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertCdb(connectionId, {
      type: 'MUTUAL_FUND',
      appliedCents: null,
      indexer: null,
      indexerPercent: null,
      lastTwelveMonthsPercent: 12,
    });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect(body.groups[0].items[0]).toMatchObject({
      contractedRate: null,
      annualRatePercent: null,
      appliedCents: null,
      gain: null,
      lastTwelveMonths: { percent: 12, cdiPercent: null },
    });
  });

  it('should_return_the_rate_and_the_gain_of_the_portfolio_when_part_of_it_has_no_data', async () => {
    // Arrange
    await insertDailyCdi(database.db);
    const connectionId = await insertConnection(database.db);
    await insertCdb(connectionId);
    await insertCdb(connectionId, {
      balanceCents: 510_000,
      appliedCents: 500_000,
      indexerPercent: 100,
    });
    await insertManualInvestment(database.db, { balanceCents: 500_000 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect({
      annualRate: body.totals.annualRate,
      gain: body.totals.gain,
      marketRates: body.marketRates,
    }).toEqual({
      annualRate: { percent: 14.42, cdiPercent: 105.3, coveragePercent: 75 },
      gain: { cents: 100_000, percent: 7.1, coveragePercent: 75 },
      marketRates: { cdi: { annualPercent: 13.65, date: '2026-11-13' }, ipca: null },
    });
  });

  it('should_keep_the_gain_and_have_no_rate_when_no_index_was_stored_yet', async () => {
    // Arrange
    const connectionId = await insertConnection(database.db);
    await insertCdb(connectionId);
    // Act
    const { status, body } = await getInvestments();
    // Assert
    expect({ status, totals: body.totals, marketRates: body.marketRates }).toEqual({
      status: 200,
      totals: {
        totalCents: 990_000,
        positionsCount: 1,
        closedCount: 0,
        annualRate: null,
        gain: { cents: 90_000, percent: 10, coveragePercent: 100 },
      },
      marketRates: { cdi: null, ipca: null },
    });
  });

  it('should_leave_the_archived_bank_out_of_the_rate_and_the_gain', async () => {
    // Arrange
    await insertDailyCdi(database.db);
    const active = await insertConnection(database.db);
    const archived = await insertConnection(database.db, { archivedAt: NOW });
    await insertCdb(active, { indexerPercent: 100 });
    await insertCdb(archived, { indexerPercent: 120, appliedCents: 100_000 });
    // Act
    const { body } = await getInvestments();
    // Assert
    expect({ annualRate: body.totals.annualRate, gain: body.totals.gain }).toEqual({
      annualRate: { percent: 13.65, cdiPercent: 100, coveragePercent: 100 },
      gain: { cents: 90_000, percent: 10, coveragePercent: 100 },
    });
  });
});
