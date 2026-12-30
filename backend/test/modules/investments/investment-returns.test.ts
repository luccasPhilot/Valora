import { describe, expect, it } from 'vitest';

import {
  groupInvestments,
  type InvestmentPosition,
} from '../../../src/modules/investments/investment-groups.js';
import { withReturns } from '../../../src/modules/investments/investment-returns.js';
import {
  type MarketRates,
  toAnnualPercent,
} from '../../../src/modules/market-indices/market-rates.js';
import { buildPosition } from '../../helpers/investment-positions.js';

const TODAY = '2026-12-29';
const YESTERDAY = '2026-12-28';
const DAILY_CDI = 0.050788;
const DAILY_RATE = {
  dailyPercent: DAILY_CDI,
  annualPercent: toAnnualPercent(DAILY_CDI),
  date: YESTERDAY,
};
const RATES: MarketRates = {
  cdi: { ...DAILY_RATE, twelveMonthsPercent: 14 },
  selic: DAILY_RATE,
  ipca: { twelveMonthsPercent: 4.82, month: '2026-11' },
};
const NO_RATES: MarketRates = { cdi: null, selic: null, ipca: null };

const CDI_100 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: null };
const CDI_110 = { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null };
const CDI_PLUS_5 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };

type Position = Partial<InvestmentPosition>;

function fixedRate(fixedAnnualPercent: number) {
  return { indexer: null, indexerPercent: null, fixedAnnualPercent };
}

function viewOf(positions: Position[], rates: MarketRates) {
  const overview = groupInvestments(positions.map((position) => buildPosition(position)));
  return withReturns(overview, { rates, today: TODAY });
}

function itemOf(position: Position, rates = RATES) {
  const item = viewOf([position], rates).groups[0]?.items[0];
  if (!item) throw new Error('Teste: a posição deveria estar na lista');
  return item;
}

function totalsOf(positions: Position[], rates = RATES) {
  return viewOf(positions, rates).totals;
}

describe('withReturns — taxa ao ano da posição', () => {
  it.each([
    ['110% do CDI', CDI_110, 15.11],
    ['CDI + 5%', CDI_PLUS_5, 19.33],
    ['100% da Selic', { indexer: 'SELIC', indexerPercent: 100, fixedAnnualPercent: null }, 13.65],
    ['IPCA + 7,45%', { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 7.45 }, 12.63],
    ['prefixado de 12,5%', fixedRate(12.5), 12.5],
  ])('should_use_the_contract_when_the_position_pays_%s', (_label, contractedRate, expected) => {
    // Arrange
    // Act
    const item = itemOf({ contractedRate });
    // Assert
    expect(item.annualRatePercent).toBe(expected);
  });

  it('should_use_the_typed_rate_when_the_position_is_manual', () => {
    // Arrange
    const position: Position = {
      source: 'manual',
      type: 'MUTUAL_FUND',
      contractedRate: CDI_PLUS_5,
    };
    // Act
    const item = itemOf(position);
    // Assert
    expect(item.annualRatePercent).toBe(19.33);
  });

  it('should_keep_the_rate_when_the_position_matures_today', () => {
    // Arrange
    // Act
    const item = itemOf({ contractedRate: fixedRate(15), dueDate: TODAY });
    // Assert
    expect(item.annualRatePercent).toBe(15);
  });

  it('should_have_no_rate_when_the_position_matured_yesterday', () => {
    // Arrange
    // Act
    const item = itemOf({ contractedRate: fixedRate(15), dueDate: YESTERDAY });
    // Assert
    expect(item.annualRatePercent).toBeNull();
  });

  it('should_have_no_rate_when_the_index_is_not_one_the_app_stores', () => {
    // Arrange
    const contractedRate = { indexer: 'IGPM', indexerPercent: 100, fixedAnnualPercent: 5 };
    // Act
    const item = itemOf({ contractedRate });
    // Assert
    expect(item.annualRatePercent).toBeNull();
  });

  it.each(['CDI', 'SELIC', 'IPCA'])(
    'should_have_no_rate_when_the_%s_was_not_stored_yet',
    (indexer) => {
      // Arrange
      const contractedRate = { indexer, indexerPercent: 100, fixedAnnualPercent: null };
      // Act
      const item = itemOf({ contractedRate }, NO_RATES);
      // Assert
      expect(item.annualRatePercent).toBeNull();
    },
  );

  it('should_have_no_rate_when_there_is_no_contracted_rate', () => {
    // Arrange
    // Act
    const item = itemOf({ contractedRate: null });
    // Assert
    expect(item.annualRatePercent).toBeNull();
  });

  it('should_ignore_the_gain_when_it_does_not_match_the_purchase_date', () => {
    // Arrange: 20% de ganho em 20 dias, porque o banco renova o título e mantém o valor antigo
    const position: Position = {
      contractedRate: CDI_100,
      purchaseDate: '2026-12-09',
      appliedCents: 100000,
      balanceCents: 120000,
    };
    // Act
    const item = itemOf(position);
    // Assert
    expect(item.annualRatePercent).toBe(13.65);
  });
});

describe('withReturns — taxa ao ano da carteira', () => {
  const CDB_100: Position = { contractedRate: CDI_100, balanceCents: 1_000_000 };
  const CDB_110: Position = { contractedRate: CDI_110, balanceCents: 500_000 };
  const FUND: Position = { type: 'MUTUAL_FUND', balanceCents: 300_000 };
  const MANUAL: Position = { source: 'manual', balanceCents: 200_000 };

  it('should_weight_by_balance_and_tell_the_coverage_when_some_positions_have_no_rate', () => {
    // Arrange
    // Act
    const { annualRate } = totalsOf([CDB_100, CDB_110, FUND, MANUAL]);
    // Assert
    expect(annualRate).toEqual({ percent: 14.14, cdiPercent: 103.3, coveragePercent: 75 });
  });

  it('should_count_the_manual_position_when_it_has_a_typed_rate', () => {
    // Arrange
    const manualWithRate = { ...MANUAL, contractedRate: fixedRate(18) };
    // Act
    const { annualRate } = totalsOf([CDB_100, CDB_110, FUND, manualWithRate]);
    // Assert
    expect(annualRate).toEqual({ percent: 14.59, cdiPercent: 106.5, coveragePercent: 85 });
  });

  it('should_match_the_percent_of_the_cdi_of_the_contract_when_there_is_a_single_title', () => {
    // Arrange
    // Act
    const { annualRate } = totalsOf([CDB_110]);
    // Assert
    expect(annualRate).toEqual({ percent: 15.11, cdiPercent: 110, coveragePercent: 100 });
  });

  it('should_not_change_when_a_fund_had_a_high_past_return', () => {
    // Arrange
    const fundOfTheYear = { ...FUND, lastTwelveMonthsPercent: 60 };
    // Act
    const { annualRate } = totalsOf([CDB_100, fundOfTheYear]);
    // Assert
    expect(annualRate).toEqual({ percent: 13.65, cdiPercent: 100, coveragePercent: 76.9 });
  });

  it('should_leave_out_the_matured_title_when_another_one_still_pays', () => {
    // Arrange
    const matured = { ...CDB_110, dueDate: YESTERDAY };
    // Act
    const { annualRate } = totalsOf([CDB_100, matured]);
    // Assert
    expect(annualRate).toEqual({ percent: 13.65, cdiPercent: 100, coveragePercent: 66.7 });
  });

  it('should_leave_out_the_redeemed_title_when_its_balance_is_zero', () => {
    // Arrange
    const redeemed = { ...CDB_110, balanceCents: 0 };
    // Act
    const { annualRate } = totalsOf([CDB_100, redeemed]);
    // Assert
    expect(annualRate).toEqual({ percent: 13.65, cdiPercent: 100, coveragePercent: 100 });
  });

  it('should_be_null_when_no_position_has_a_rate', () => {
    // Arrange
    // Act
    const { annualRate } = totalsOf([FUND, MANUAL]);
    // Assert
    expect(annualRate).toBeNull();
  });

  it('should_have_no_cdi_equivalent_when_the_cdi_was_not_stored_yet', () => {
    // Arrange
    // Act
    const { annualRate } = totalsOf([{ contractedRate: fixedRate(12.5) }], NO_RATES);
    // Assert
    expect(annualRate).toEqual({ percent: 12.5, cdiPercent: null, coveragePercent: 100 });
  });
});

describe('withReturns — rendimento desde a aplicação', () => {
  it.each([
    ['há ganho', 900_000, 990_000, { cents: 90_000, percent: 10 }],
    ['há perda', 500_000, 480_000, { cents: -20_000, percent: -4 }],
  ])(
    'should_compare_the_balance_with_the_applied_value_when_%s',
    (_label, applied, balance, gain) => {
      // Arrange
      // Act
      const item = itemOf({ appliedCents: applied, balanceCents: balance });
      // Assert
      expect(item.gain).toEqual(gain);
    },
  );

  it.each([null, 0])('should_have_no_gain_when_the_applied_value_is_%s', (appliedCents) => {
    // Arrange
    // Act
    const item = itemOf({ appliedCents });
    // Assert
    expect(item.gain).toBeNull();
  });

  it('should_sum_only_the_positions_with_an_applied_value_when_the_portfolio_has_a_fund', () => {
    // Arrange
    const positions: Position[] = [
      { appliedCents: 900_000, balanceCents: 990_000 },
      { appliedCents: 500_000, balanceCents: 510_000 },
      { type: 'MUTUAL_FUND', balanceCents: 500_000 },
    ];
    // Act
    const { gain } = totalsOf(positions);
    // Assert
    expect(gain).toEqual({ cents: 100_000, percent: 7.1, coveragePercent: 75 });
  });

  it('should_count_the_manual_position_when_it_has_an_applied_value', () => {
    // Arrange
    const manual: Position = { source: 'manual', appliedCents: 200_000, balanceCents: 210_000 };
    // Act
    const { gain } = totalsOf([manual, { balanceCents: 210_000 }]);
    // Assert
    expect(gain).toEqual({ cents: 10_000, percent: 5, coveragePercent: 50 });
  });

  it('should_be_null_when_no_position_has_an_applied_value', () => {
    // Arrange
    // Act
    const { gain } = totalsOf([{ appliedCents: null }]);
    // Assert
    expect(gain).toBeNull();
  });
});

describe('withReturns — rentabilidade de 12 meses', () => {
  const FUND: Position = { type: 'MUTUAL_FUND', lastTwelveMonthsPercent: 12 };

  it('should_compare_with_the_cdi_of_the_same_period_when_both_are_known', () => {
    // Arrange
    // Act
    const item = itemOf(FUND);
    // Assert
    expect(item.lastTwelveMonths).toEqual({ percent: 12, cdiPercent: 85.7 });
  });

  it('should_have_no_comparison_when_there_are_not_12_months_of_cdi', () => {
    // Arrange
    const rates = { ...RATES, cdi: { ...DAILY_RATE, twelveMonthsPercent: null } };
    // Act
    const item = itemOf(FUND, rates);
    // Assert
    expect(item.lastTwelveMonths).toEqual({ percent: 12, cdiPercent: null });
  });

  it('should_be_null_when_the_bank_does_not_send_the_past_return', () => {
    // Arrange
    // Act
    const item = itemOf({ ...FUND, lastTwelveMonthsPercent: null });
    // Assert
    expect(item.lastTwelveMonths).toBeNull();
  });
});

describe('withReturns — índices', () => {
  it('should_round_the_indices_to_two_decimals_and_tell_their_dates', () => {
    // Arrange
    // Act
    const { marketRates } = viewOf([], RATES);
    // Assert
    expect(marketRates).toEqual({
      cdi: { annualPercent: 13.65, date: YESTERDAY },
      ipca: { twelveMonthsPercent: 4.82, month: '2026-11' },
    });
  });

  it('should_return_null_indices_when_nothing_was_stored_yet', () => {
    // Arrange
    // Act
    const { marketRates } = viewOf([], NO_RATES);
    // Assert
    expect(marketRates).toEqual({ cdi: null, ipca: null });
  });
});
