import { describe, expect, it, vi } from 'vitest';

import type { BcbClient } from '../../../src/modules/market-indices/bcb-client.js';
import type { MarketIndicesRepository } from '../../../src/modules/market-indices/market-indices.repository.js';
import { MarketIndicesService } from '../../../src/modules/market-indices/market-indices.service.js';
import type { MarketIndexSeries } from '../../../src/modules/market-indices/market-indices.types.js';

const NOW = new Date('2026-12-28T12:00:00Z');
const EMPTY_SERIES: MarketIndexSeries = { CDI: [], SELIC: [], IPCA: [] };

function buildService(series: MarketIndexSeries = EMPTY_SERIES) {
  const fetchSeries = vi.fn<BcbClient['fetchSeries']>(async (code) => [
    { date: '2026-12-24', percent: code === 'IPCA' ? 0.38 : 0.050788 },
  ]);
  const save = vi.fn<MarketIndicesRepository['save']>(async () => undefined);
  const warn = vi.fn<(details: Record<string, unknown>, message: string) => void>();
  const service = new MarketIndicesService({
    client: { fetchSeries },
    repository: { save, findRecentSeries: async () => series },
    logger: { warn },
    now: () => NOW,
  });
  return { service, fetchSeries, save, warn };
}

describe('MarketIndicesService', () => {
  it('should_store_the_last_eighteen_months_of_each_index_when_refreshing', async () => {
    // Arrange
    const { service, fetchSeries, save } = buildService();
    const window = { from: '2025-06-28', to: '2026-12-28' };
    // Act
    await service.refresh();
    // Assert
    expect(fetchSeries.mock.calls).toEqual([
      ['CDI', window],
      ['SELIC', window],
      ['IPCA', window],
    ]);
    expect(save.mock.calls).toEqual([
      ['CDI', [{ date: '2026-12-24', percent: 0.050788 }]],
      ['SELIC', [{ date: '2026-12-24', percent: 0.050788 }]],
      ['IPCA', [{ date: '2026-12-24', percent: 0.38 }]],
    ]);
  });

  it('should_store_the_other_indices_when_one_fails', async () => {
    // Arrange
    const { service, fetchSeries, save, warn } = buildService();
    fetchSeries.mockImplementation(async (code) => {
      if (code === 'IPCA') throw new SyntaxError('Unexpected token < in https://api.bcb.gov.br');
      return [{ date: '2026-12-24', percent: 0.050788 }];
    });
    // Act
    await service.refresh();
    // Assert
    expect(save.mock.calls.map(([code]) => code)).toEqual(['CDI', 'SELIC']);
    expect(warn.mock.calls).toEqual([
      [{ index: 'IPCA', errorType: 'SyntaxError' }, 'market index refresh failed'],
    ]);
  });

  it('should_resolve_when_nothing_can_be_stored', async () => {
    // Arrange
    const { service, save, warn } = buildService();
    save.mockRejectedValue(new Error('database is down'));
    // Act
    const refresh = service.refresh();
    // Assert
    await expect(refresh).resolves.toBeUndefined();
    expect(warn.mock.calls.map(([details]) => details)).toEqual([
      { index: 'CDI', errorType: 'Error' },
      { index: 'SELIC', errorType: 'Error' },
      { index: 'IPCA', errorType: 'Error' },
    ]);
  });

  it('should_calculate_the_rates_from_the_stored_series', async () => {
    // Arrange
    const { service } = buildService({
      ...EMPTY_SERIES,
      CDI: [{ date: '2026-12-24', percent: 0.050788 }],
    });
    // Act
    const rates = await service.currentRates();
    // Assert
    expect(rates).toMatchObject({ cdi: { date: '2026-12-24' }, selic: null, ipca: null });
  });
});
