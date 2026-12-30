import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { marketIndices } from '../../src/db/schema.js';
import { AlertEvaluator } from '../../src/modules/alerts/alert-evaluator.js';
import {
  MARKET_INDEX_CODES,
  type MarketIndexCode,
} from '../../src/modules/market-indices/market-indices.types.js';
import { buildSyncHarness, runSync, type SyncHarness } from './sync-harness.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

const REFRESH_FAILED_MESSAGE = 'market index refresh failed';

let harness: SyncHarness;

beforeEach(async () => {
  const database = connectTestDatabase();
  await truncateAllTables(database);
  harness = buildSyncHarness({ database });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await harness.app.close();
});

async function storedDays(code: MarketIndexCode) {
  return harness.database.db
    .select({ date: marketIndices.date, percent: marketIndices.percent })
    .from(marketIndices)
    .where(eq(marketIndices.code, code))
    .orderBy(marketIndices.date);
}

describe('índices do Banco Central na sincronização', () => {
  it('should_store_each_index_once_when_the_sync_runs_twice', async () => {
    // Arrange
    await runSync(harness.syncService);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect({
      CDI: await storedDays('CDI'),
      SELIC: await storedDays('SELIC'),
      IPCA: await storedDays('IPCA'),
    }).toEqual({
      CDI: [{ date: '2026-11-13', percent: 0.050788 }],
      SELIC: [{ date: '2026-11-13', percent: 0.050788 }],
      IPCA: [{ date: '2026-10-01', percent: 0.44 }],
    });
  });

  it('should_store_every_missing_day_when_the_server_was_off_for_a_month', async () => {
    // Arrange
    await runSync(harness.syncService);
    const missingDays = ['16/11/2026', '17/11/2026', '15/12/2026', '16/12/2026'];
    harness.bcb.series.CDI = [...harness.bcb.series.CDI, ...missingDays.map(toDefaultRate)];
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await storedDays('CDI')).map(({ date }) => date)).toEqual([
      '2026-11-13',
      '2026-11-16',
      '2026-11-17',
      '2026-12-15',
      '2026-12-16',
    ]);
  });

  it('should_store_the_indices_when_a_bank_fails', async () => {
    // Arrange
    harness.sdk.removeItem('item-1');
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    expect({ status: run.status, days: (await storedDays('CDI')).length }).toEqual({
      status: 'partial',
      days: 1,
    });
  });

  it('should_store_the_other_indices_when_one_series_fails', async () => {
    // Arrange
    harness.bcb.offlineIndices.add('IPCA');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect({
      cdi: (await storedDays('CDI')).length,
      selic: (await storedDays('SELIC')).length,
      ipca: (await storedDays('IPCA')).length,
    }).toEqual({ cdi: 1, selic: 1, ipca: 0 });
  });

  it('should_keep_what_was_stored_when_the_answer_comes_in_another_format', async () => {
    // Arrange
    await runSync(harness.syncService);
    harness.bcb.series.CDI = [
      { data: '16/11/2026', valor: '0.050788' },
      { data: '17/11/2026', valor: 'n/d' },
    ];
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await storedDays('CDI')).toEqual([{ date: '2026-11-13', percent: 0.050788 }]);
  });

  it('should_keep_the_banks_result_and_evaluate_the_alerts_when_the_central_bank_is_offline', async () => {
    // Arrange
    const evaluateAll = vi.spyOn(AlertEvaluator.prototype, 'evaluateAll');
    const onlineRun = await runSync(harness.syncService);
    for (const code of MARKET_INDEX_CODES) harness.bcb.offlineIndices.add(code);
    // Act
    const offlineRun = await runSync(harness.syncService);
    // Assert
    expect({
      status: offlineRun.status,
      investments: offlineRun.stats?.investments,
      evaluations: evaluateAll.mock.calls.length,
    }).toEqual({
      status: 'success',
      investments: onlineRun.stats?.investments,
      evaluations: 2,
    });
  });

  it('should_log_the_index_and_the_error_type_without_the_address_when_the_central_bank_is_offline', async () => {
    // Arrange
    for (const code of MARKET_INDEX_CODES) harness.bcb.offlineIndices.add(code);
    // Act
    await runSync(harness.syncService);
    // Assert
    const failures = harness.logLines
      .filter((line) => line.msg === REFRESH_FAILED_MESSAGE)
      .map(({ index, errorType }) => ({ index, errorType }));
    expect(failures).toEqual(
      MARKET_INDEX_CODES.map((index) => ({ index, errorType: 'TypeError' })),
    );
    expect(JSON.stringify(harness.logLines)).not.toContain('bcb.gov.br');
  });
});

function toDefaultRate(data: string) {
  return { data, valor: '0.050788' };
}
