import { describe, expect, it } from 'vitest';

import type {
  MarketIndexEntry,
  MarketIndexSeries,
} from '../../../src/modules/market-indices/market-indices.types.js';
import {
  calculateMarketRates,
  toAnnualPercent,
  toDailyPercent,
} from '../../../src/modules/market-indices/market-rates.js';
import { addDays, addMonthsKeepingDay } from '../../../src/shared/dates.js';

const IPCA_OF_TWELVE_MONTHS = [
  0.52, 0.33, 0.4, 0.45, 0.38, 0.41, 0.29, 0.35, 0.42, 0.36, 0.44, 0.38,
];

function seriesWith(overrides: Partial<MarketIndexSeries>): MarketIndexSeries {
  return { CDI: [], SELIC: [], IPCA: [], ...overrides };
}

function monthsFrom(firstMonth: string, percents: readonly number[]): MarketIndexEntry[] {
  return percents.map((percent, index) => ({
    date: addMonthsKeepingDay(firstMonth, index),
    percent,
  }));
}

/** Um valor por dia, de `from` até `to`, com os dois incluídos. */
function everyDay(from: string, to: string, percent: number): MarketIndexEntry[] {
  const entries: MarketIndexEntry[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) entries.push({ date, percent });
  return entries;
}

describe('calculateMarketRates', () => {
  it('should_annualize_the_last_stored_day_when_the_daily_rates_are_known', () => {
    // Arrange
    const series = seriesWith({
      CDI: [
        { date: '2026-12-23', percent: 0.054 },
        { date: '2026-12-24', percent: 0.050788 },
      ],
      SELIC: [{ date: '2026-12-23', percent: 0.050788 }],
    });
    // Act
    const rates = calculateMarketRates(series);
    // Assert
    expect(rates.cdi).toMatchObject({ dailyPercent: 0.050788, date: '2026-12-24' });
    expect(rates.cdi?.annualPercent).toBeCloseTo(13.65, 2);
    expect(rates.selic).toMatchObject({ dailyPercent: 0.050788, date: '2026-12-23' });
    expect(rates.selic?.annualPercent).toBeCloseTo(13.65, 2);
  });

  it('should_use_the_last_stored_day_when_the_index_stopped', () => {
    // Arrange (hoje é 28/12/2026 e o índice parou no dia 10)
    const series = seriesWith({ CDI: [{ date: '2026-12-10', percent: 0.050788 }] });
    // Act
    const rates = calculateMarketRates(series);
    // Assert
    expect(rates.cdi?.date).toBe('2026-12-10');
  });

  it('should_accumulate_only_the_last_twelve_months_of_the_cdi_when_the_series_is_longer', () => {
    // Arrange (um valor maior antes do período não pode entrar na conta)
    const CDI = [
      ...everyDay('2025-12-20', '2025-12-24', 5),
      ...everyDay('2025-12-25', '2026-12-24', 0.05),
    ];
    // Act
    const rates = calculateMarketRates(seriesWith({ CDI }));
    // Assert
    expect(rates.cdi?.twelveMonthsPercent).toBeCloseTo((1.0005 ** 365 - 1) * 100, 6);
  });

  it('should_leave_the_twelve_months_of_the_cdi_null_when_the_period_is_not_covered', () => {
    // Arrange (falta o dia 24/12/2025, o que mostraria que o período começou coberto)
    const CDI = everyDay('2025-12-25', '2026-12-24', 0.05);
    // Act
    const rates = calculateMarketRates(seriesWith({ CDI }));
    // Assert
    expect(rates.cdi?.annualPercent).toBeGreaterThan(0);
    expect(rates.cdi?.twelveMonthsPercent).toBeNull();
  });

  it('should_accumulate_the_last_twelve_months_of_the_ipca_when_they_are_all_stored', () => {
    // Arrange
    const IPCA = monthsFrom('2025-11-01', [9.99, ...IPCA_OF_TWELVE_MONTHS]);
    // Act
    const rates = calculateMarketRates(seriesWith({ IPCA }));
    // Assert
    expect(rates.ipca?.month).toBe('2026-11');
    expect(rates.ipca?.twelveMonthsPercent).toBeCloseTo(4.83, 2);
  });

  it('should_leave_the_ipca_null_when_only_eleven_months_are_stored', () => {
    // Arrange
    const IPCA = monthsFrom('2026-01-01', IPCA_OF_TWELVE_MONTHS.slice(1));
    // Act
    const rates = calculateMarketRates(seriesWith({ IPCA }));
    // Assert
    expect(IPCA).toHaveLength(11);
    expect(rates.ipca).toBeNull();
  });

  it('should_leave_the_ipca_null_when_a_month_in_the_middle_is_missing', () => {
    // Arrange
    const IPCA = monthsFrom('2025-11-01', [0.3, ...IPCA_OF_TWELVE_MONTHS]).filter(
      ({ date }) => date !== '2026-05-01',
    );
    // Act
    const rates = calculateMarketRates(seriesWith({ IPCA }));
    // Assert
    expect(IPCA).toHaveLength(12);
    expect(rates.ipca).toBeNull();
  });

  it('should_leave_every_rate_null_when_nothing_is_stored', () => {
    // Arrange
    const series = seriesWith({});
    // Act
    const rates = calculateMarketRates(series);
    // Assert
    expect(rates).toEqual({ cdi: null, selic: null, ipca: null });
  });
});

describe('toDailyPercent', () => {
  it('should_give_back_the_daily_rate_when_it_was_annualized', () => {
    // Arrange
    const annualPercent = toAnnualPercent(0.050788);
    // Act
    const dailyPercent = toDailyPercent(annualPercent);
    // Assert
    expect(dailyPercent).toBeCloseTo(0.050788, 10);
  });
});
