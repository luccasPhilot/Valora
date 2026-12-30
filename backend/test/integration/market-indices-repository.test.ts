import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { marketIndices } from '../../src/db/schema.js';
import { MarketIndicesRepository } from '../../src/modules/market-indices/market-indices.repository.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

describe('MarketIndicesRepository', () => {
  const database = connectTestDatabase();
  const repository = new MarketIndicesRepository(database.db);

  beforeEach(async () => {
    await truncateAllTables(database);
  });

  afterAll(async () => {
    await database.pool.end();
  });

  it('should_update_the_day_instead_of_repeating_it_when_the_index_is_saved_again', async () => {
    // Arrange
    await repository.save('CDI', [
      { date: '2026-12-23', percent: 0.05 },
      { date: '2026-12-24', percent: 0.05 },
    ]);
    // Act
    await repository.save('CDI', [{ date: '2026-12-24', percent: 0.050788 }]);
    // Assert
    const stored = await database.db.select().from(marketIndices).orderBy(marketIndices.date);
    expect(stored).toEqual([
      { code: 'CDI', date: '2026-12-23', percent: 0.05 },
      { code: 'CDI', date: '2026-12-24', percent: 0.050788 },
    ]);
  });

  it('should_change_nothing_when_there_is_nothing_to_save', async () => {
    // Arrange / Act
    await repository.save('IPCA', []);
    // Assert
    expect(await database.db.$count(marketIndices)).toBe(0);
  });

  it('should_read_each_index_from_thirteen_months_before_its_own_last_day', async () => {
    // Arrange (o CDI parou em março; o IPCA seguiu até novembro)
    await repository.save('CDI', [
      { date: '2026-03-10', percent: 0.055 },
      { date: '2025-02-10', percent: 0.052 },
      { date: '2025-02-07', percent: 0.051 },
    ]);
    await repository.save('IPCA', [
      { date: '2026-11-01', percent: 0.36 },
      { date: '2025-10-01', percent: 0.4 },
      { date: '2025-09-01', percent: 0.5 },
    ]);
    // Act
    const series = await repository.findRecentSeries();
    // Assert
    expect(series).toEqual({
      CDI: [
        { date: '2025-02-10', percent: 0.052 },
        { date: '2026-03-10', percent: 0.055 },
      ],
      SELIC: [],
      IPCA: [
        { date: '2025-10-01', percent: 0.4 },
        { date: '2026-11-01', percent: 0.36 },
      ],
    });
  });
});
