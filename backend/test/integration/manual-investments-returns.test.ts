import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { investments, investmentSnapshots } from '../../src/db/schema.js';
import { buildTestApp, type TestApp } from '../helpers/test-app.js';
import { insertDailyCdi, insertInvestmentSnapshot, insertManualInvestment } from './fixtures.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

// 10h em São Paulo, 15 de novembro de 2026.
const NOW = new Date('2026-11-15T13:00:00Z');
const TODAY = '2026-11-15';
const YESTERDAY = '2026-11-14';
const TEN_DAYS_AGO = '2026-11-05';
const FUND_CENTS = 2_500_000;
const APPLIED_CENTS = 2_400_000;
const NEW_FUND = {
  name: 'Fundo INCO',
  institutionName: 'INCO',
  type: 'MUTUAL_FUND',
  balanceCents: FUND_CENTS,
};
const CDI_110 = { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null };
const CDI_PLUS_5 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };
const IPCA_PLUS_8 = { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 8 };
const FIXED_15 = { indexer: null, indexerPercent: null, fixedAnnualPercent: 15 };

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

async function create(fields: object) {
  const response = await testApp.app.inject({
    method: 'POST',
    url: '/api/v1/investments',
    payload: { ...NEW_FUND, ...fields },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

async function patch(id: string, changes: object) {
  const response = await testApp.app.inject({
    method: 'PATCH',
    url: `/api/v1/investments/${id}`,
    payload: changes,
  });
  return { statusCode: response.statusCode, body: response.json() };
}

async function getPortfolio() {
  const response = await testApp.app.inject({ method: 'GET', url: '/api/v1/investments' });
  const { totals, groups } = response.json();
  return { totals, item: groups[0]?.items[0] };
}

async function snapshotsOf(investmentId: string) {
  return database.db
    .select({
      date: investmentSnapshots.date,
      balanceCents: investmentSnapshots.balanceCents,
      appliedCents: investmentSnapshots.appliedCents,
    })
    .from(investmentSnapshots)
    .where(eq(investmentSnapshots.investmentId, investmentId));
}

describe('POST /api/v1/investments — valor aplicado, taxa e vencimento', () => {
  it('should_return_nulls_when_the_optional_fields_are_not_sent', async () => {
    // Arrange / Act
    const { body } = await create({});
    // Assert
    expect(body).toMatchObject({ appliedCents: null, contractedRate: null, dueDate: null });
  });

  it('should_have_a_gain_when_the_applied_value_is_sent', async () => {
    // Arrange / Act
    const { statusCode, body } = await create({ appliedCents: APPLIED_CENTS });
    const { item } = await getPortfolio();
    // Assert
    expect({ statusCode, applied: body.appliedCents, gain: item.gain }).toEqual({
      statusCode: 201,
      applied: APPLIED_CENTS,
      gain: { cents: 100_000, percent: 4.2 },
    });
  });

  it.each([CDI_110, CDI_PLUS_5, IPCA_PLUS_8, FIXED_15])(
    'should_return_the_same_rate_when_it_is_$indexer $indexerPercent $fixedAnnualPercent',
    async (contractedRate) => {
      // Arrange / Act
      const { statusCode, body } = await create({ contractedRate });
      // Assert
      expect({ statusCode, contractedRate: body.contractedRate }).toEqual({
        statusCode: 201,
        contractedRate,
      });
    },
  );

  it.each(['2028-03-15', YESTERDAY])(
    'should_return_the_due_date_when_it_is_%s',
    async (dueDate) => {
      // Arrange / Act
      const { statusCode, body } = await create({ dueDate });
      // Assert
      expect({ statusCode, dueDate: body.dueDate }).toEqual({ statusCode: 201, dueDate });
    },
  );

  it('should_save_the_applied_value_in_todays_snapshot_when_the_position_is_created', async () => {
    // Arrange / Act
    const { body } = await create({ appliedCents: APPLIED_CENTS });
    // Assert
    expect(await snapshotsOf(body.id)).toEqual([
      { date: TODAY, balanceCents: FUND_CENTS, appliedCents: APPLIED_CENTS },
    ]);
  });

  it.each([
    ['o aplicado é zero', { appliedCents: 0 }, 'appliedCents'],
    ['o aplicado é negativo', { appliedCents: -100 }, 'appliedCents'],
    ['o aplicado tem casas decimais', { appliedCents: 10.5 }, 'appliedCents'],
    ['o vencimento não existe', { dueDate: '2028-02-31' }, 'dueDate'],
    ['o vencimento não é uma data', { dueDate: '15/03/2028' }, 'dueDate'],
    ['a taxa é zero', { contractedRate: { ...CDI_110, indexerPercent: 0 } }, 'contractedRate'],
    [
      'a taxa perdeu a vírgula',
      { contractedRate: { ...FIXED_15, fixedAnnualPercent: 1500 } },
      'contractedRate',
    ],
    [
      'o percentual do CDI passa do limite',
      { contractedRate: { ...CDI_110, indexerPercent: 500.01 } },
      'contractedRate',
    ],
    [
      'a taxa tem três casas',
      { contractedRate: { ...FIXED_15, fixedAnnualPercent: 12.345 } },
      'contractedRate',
    ],
    [
      'a taxa é 110% do CDI + 2%',
      { contractedRate: { ...CDI_110, fixedAnnualPercent: 2 } },
      'contractedRate',
    ],
    ['a taxa é em IGP-M', { contractedRate: { ...CDI_PLUS_5, indexer: 'IGPM' } }, 'contractedRate'],
    [
      'a taxa vem sem nenhum percentual',
      { contractedRate: { ...FIXED_15, fixedAnnualPercent: null } },
      'contractedRate',
    ],
  ])('should_reject_and_save_nothing_when_%s', async (_label, fields, field) => {
    // Arrange / Act
    const { statusCode, body } = await create(fields);
    // Assert
    expect({
      statusCode,
      code: body.error.code,
      fields: body.error.details.map((detail: { field: string }) => detail.field),
      stored: await database.db.query.investments.findMany(),
    }).toEqual({ statusCode: 400, code: 'VALIDATION_ERROR', fields: [field], stored: [] });
  });
});

describe('PATCH /api/v1/investments/:id — valor aplicado, taxa e vencimento', () => {
  it('should_have_a_gain_and_keep_the_day_and_the_snapshots_when_only_the_applied_value_is_sent', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { balanceUpdatedOn: TEN_DAYS_AGO });
    await insertInvestmentSnapshot(database.db, id, TEN_DAYS_AGO, FUND_CENTS);
    // Act
    const { body } = await patch(id, { appliedCents: APPLIED_CENTS });
    const { item } = await getPortfolio();
    // Assert
    expect({
      day: body.balanceUpdatedOn,
      gain: item.gain,
      snapshots: await snapshotsOf(id),
    }).toEqual({
      day: TEN_DAYS_AGO,
      gain: { cents: 100_000, percent: 4.2 },
      snapshots: [{ date: TEN_DAYS_AGO, balanceCents: FUND_CENTS, appliedCents: null }],
    });
  });

  it('should_leave_the_gain_of_the_portfolio_when_the_applied_value_is_removed', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { appliedCents: APPLIED_CENTS });
    // Act
    const { body } = await patch(id, { appliedCents: null });
    const { totals, item } = await getPortfolio();
    // Assert
    expect({ applied: body.appliedCents, item: item.gain, portfolio: totals.gain }).toEqual({
      applied: null,
      item: null,
      portfolio: null,
    });
  });

  it('should_pay_the_rate_and_keep_the_day_when_only_the_rate_is_sent', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { balanceUpdatedOn: TEN_DAYS_AGO });
    // Act
    const { body } = await patch(id, { contractedRate: FIXED_15 });
    const { item } = await getPortfolio();
    // Assert
    expect({ day: body.balanceUpdatedOn, annualRatePercent: item.annualRatePercent }).toEqual({
      day: TEN_DAYS_AGO,
      annualRatePercent: 15,
    });
  });

  it('should_replace_the_whole_rate_when_the_new_one_has_no_indexer', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, CDI_PLUS_5);
    // Act
    const { body } = await patch(id, { contractedRate: FIXED_15 });
    // Assert
    expect(body.contractedRate).toEqual(FIXED_15);
  });

  it('should_leave_the_rate_of_the_portfolio_when_the_rate_is_removed', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, FIXED_15);
    // Act
    const { body } = await patch(id, { contractedRate: null });
    const { totals } = await getPortfolio();
    // Assert
    expect({ rate: body.contractedRate, portfolio: totals.annualRate }).toEqual({
      rate: null,
      portfolio: null,
    });
  });

  it('should_keep_the_rate_and_the_due_date_when_only_the_value_is_updated', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { ...CDI_PLUS_5, dueDate: '2028-03-15' });
    // Act
    const { body } = await patch(id, { balanceCents: 2_600_000 });
    // Assert
    expect({ rate: body.contractedRate, dueDate: body.dueDate }).toEqual({
      rate: CDI_PLUS_5,
      dueDate: '2028-03-15',
    });
  });

  it('should_pay_again_with_the_same_balance_when_the_due_date_is_extended', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { ...FIXED_15, dueDate: YESTERDAY });
    const { item: matured } = await getPortfolio();
    // Act
    const { body } = await patch(id, { dueDate: '2028-09-15' });
    const { item: extended } = await getPortfolio();
    // Assert
    expect({
      before: matured.annualRatePercent,
      after: extended.annualRatePercent,
      balanceCents: body.balanceCents,
    }).toEqual({ before: null, after: 15, balanceCents: FUND_CENTS });
  });

  it('should_save_the_applied_value_in_todays_snapshot_when_the_value_is_updated', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { appliedCents: APPLIED_CENTS });
    // Act
    await patch(id, { balanceCents: 2_600_000 });
    // Assert
    expect(await snapshotsOf(id)).toEqual([
      { date: TODAY, balanceCents: 2_600_000, appliedCents: APPLIED_CENTS },
    ]);
  });

  it('should_save_the_snapshot_without_the_applied_value_when_the_position_is_closed', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, { appliedCents: APPLIED_CENTS });
    await patch(id, { balanceCents: FUND_CENTS });
    // Act
    await patch(id, { balanceCents: 0 });
    // Assert
    expect(await snapshotsOf(id)).toEqual([{ date: TODAY, balanceCents: 0, appliedCents: null }]);
  });
});

describe('GET /api/v1/investments — posição manual na carteira', () => {
  it('should_count_in_the_rate_and_in_the_gain_when_the_user_typed_both', async () => {
    // Arrange
    await insertDailyCdi(database.db);
    await insertManualInvestment(database.db, { ...CDI_PLUS_5, appliedCents: APPLIED_CENTS });
    // Act
    const { totals } = await getPortfolio();
    // Assert
    expect({ annualRate: totals.annualRate, gain: totals.gain }).toEqual({
      annualRate: { percent: 19.33, cdiPercent: 138.1, coveragePercent: 100 },
      gain: { cents: 100_000, percent: 4.2, coveragePercent: 100 },
    });
  });

  it('should_leave_the_rate_but_keep_the_gain_when_the_position_matured', async () => {
    // Arrange
    await insertManualInvestment(database.db, {
      ...FIXED_15,
      dueDate: YESTERDAY,
      appliedCents: APPLIED_CENTS,
    });
    // Act
    const { totals } = await getPortfolio();
    // Assert
    expect({ annualRate: totals.annualRate, gain: totals.gain?.cents }).toEqual({
      annualRate: null,
      gain: 100_000,
    });
  });

  it('should_keep_the_typed_balance_when_the_position_has_a_rate_and_was_not_updated', async () => {
    // Arrange
    const id = await insertManualInvestment(database.db, {
      ...FIXED_15,
      balanceUpdatedOn: '2026-10-16',
    });
    // Act
    const { item } = await getPortfolio();
    const [stored] = await database.db
      .select({ balanceCents: investments.balanceCents })
      .from(investments)
      .where(eq(investments.id, id));
    // Assert
    expect({ shown: item.balanceCents, stored: stored?.balanceCents }).toEqual({
      shown: FUND_CENTS,
      stored: FUND_CENTS,
    });
  });
});
