import { describe, expect, it } from 'vitest';

import type { InvestmentItem } from '@/lib/api/investments';

import { NO_POSITION_RETURNS } from '../../../test/helpers/investments';
import {
  describeClosedPositions,
  describeContractedRate,
  describeDueDate,
  describeMarketRates,
  describePositions,
  describeReturnTerms,
  investmentSubtypeLabel,
  investmentTypeInfo,
} from './investment-labels';

describe('investmentTypeInfo', () => {
  it('should_return_renda_fixa_when_the_type_is_fixed_income', () => {
    // Arrange & Act
    const info = investmentTypeInfo('FIXED_INCOME');
    // Assert
    expect(info.label).toBe('Renda fixa');
  });

  it.each([
    ['MUTUAL_FUND', 'Fundos'],
    ['EQUITY', 'Ações'],
    ['ETF', 'ETFs'],
    ['SECURITY', 'Títulos e previdência'],
    ['COE', 'COE'],
    ['CRYPTO', 'Criptomoedas'],
    ['OTHER', 'Outros'],
  ])('should_translate_%s_to_%s_when_the_type_is_known', (type, label) => {
    // Arrange & Act
    const info = investmentTypeInfo(type);
    // Assert
    expect(info.label).toBe(label);
  });

  it('should_fall_back_to_outros_when_the_type_is_unknown', () => {
    // Arrange & Act
    const info = investmentTypeInfo('NEW_TYPE');
    // Assert
    expect(info.label).toBe('Outros');
  });
});

describe('investmentSubtypeLabel', () => {
  it('should_translate_treasury_to_tesouro_direto_when_the_subtype_is_known', () => {
    // Arrange & Act
    const label = investmentSubtypeLabel('TREASURY');
    // Assert
    expect(label).toBe('Tesouro Direto');
  });

  it('should_keep_cdb_when_the_subtype_is_cdb', () => {
    // Arrange & Act
    const label = investmentSubtypeLabel('CDB');
    // Assert
    expect(label).toBe('CDB');
  });

  it('should_make_an_unknown_code_readable_when_it_has_no_translation', () => {
    // Arrange & Act
    const label = investmentSubtypeLabel('NEW_KIND_OF_FUND');
    // Assert
    expect(label).toBe('New kind of fund');
  });
});

describe('describeContractedRate', () => {
  it.each([
    ['CDI', 108, null, '108% do CDI'],
    ['SELIC', 100, null, '100% da Selic'],
    ['CDI', 100, 5, 'CDI + 5%'],
    ['CDI', 110, 2, '110% do CDI + 2%'],
    ['IPCA', 100, 7.45, 'IPCA + 7,45%'],
    ['IGPM', 100, 5, 'IGP-M + 5%'],
    ['DOLAR', 100, 4, 'Dólar + 4%'],
    ['EURO', 100, null, '100% do euro'],
  ])(
    'should_write_the_rate_as_in_the_contract_when_it_is_%s_%d_%s',
    (indexer, indexerPercent, fixedAnnualPercent, expected) => {
      // Arrange & Act
      const text = describeContractedRate({ indexer, indexerPercent, fixedAnnualPercent });
      // Assert
      expect(text).toBe(expected);
    },
  );

  it('should_say_the_rate_is_per_year_when_there_is_only_a_fixed_rate', () => {
    // Arrange & Act
    const text = describeContractedRate({
      indexer: null,
      indexerPercent: null,
      fixedAnnualPercent: 12.5,
    });
    // Assert
    expect(text).toBe('12,5% a.a.');
  });

  it.each([
    [5, 'TR + 5%'],
    [null, '100% de TR'],
  ])(
    'should_show_the_code_when_the_indexer_is_unknown_and_the_fixed_rate_is_%s',
    (fixedAnnualPercent, expected) => {
      // Arrange & Act
      const text = describeContractedRate({
        indexer: 'TR',
        indexerPercent: 100,
        fixedAnnualPercent,
      });
      // Assert
      expect(text).toBe(expected);
    },
  );
});

describe('describeDueDate', () => {
  it.each([
    ['2029-09-17', 'Vence em set. 2029'],
    ['2028-03-15', 'Vence em mar. 2028'],
    ['2028-03-14', 'Venceu em mar. 2028'],
  ])('should_say_the_month_and_if_it_is_over_when_the_due_date_is_%s', (dueDate, expected) => {
    // Arrange & Act
    const text = describeDueDate(dueDate, '2028-03-15');
    // Assert
    expect(text).toBe(expected);
  });
});

describe('describeReturnTerms', () => {
  const TODAY = '2026-11-15';
  const ITEM: InvestmentItem = {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'CDB',
    subtype: 'CDB',
    balanceCents: 100000,
    percent: 100,
    institutionName: 'Nubank',
    source: 'open_finance',
    balanceUpdatedOn: null,
    ...NO_POSITION_RETURNS,
  };
  const CDI_PLUS_5 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };
  const FIXED = { indexer: null, indexerPercent: null, fixedAnnualPercent: 12.5 };

  it('should_have_the_contract_the_yearly_rate_and_the_due_date_when_all_are_known', () => {
    // Arrange
    const item = {
      ...ITEM,
      contractedRate: CDI_PLUS_5,
      annualRatePercent: 19.33,
      dueDate: '2028-03-15',
    };
    // Act & Assert
    expect(describeReturnTerms(item, TODAY)).toEqual([
      'CDI + 5%',
      '19,33% a.a.',
      'Vence em mar. 2028',
    ]);
  });

  it('should_show_the_rate_only_once_when_it_is_fixed', () => {
    // Arrange
    const item = { ...ITEM, contractedRate: FIXED, annualRatePercent: 12.5 };
    // Act & Assert
    expect(describeReturnTerms(item, TODAY)).toEqual(['12,5% a.a.']);
  });

  it('should_leave_the_yearly_rate_out_when_the_title_is_over', () => {
    // Arrange
    const item = { ...ITEM, contractedRate: CDI_PLUS_5, dueDate: '2026-11-14' };
    // Act & Assert
    expect(describeReturnTerms(item, TODAY)).toEqual(['CDI + 5%', 'Venceu em nov. 2026']);
  });

  it('should_show_the_past_return_when_the_position_is_a_fund', () => {
    // Arrange
    const item = { ...ITEM, lastTwelveMonths: { percent: 12, cdiPercent: 85.7 } };
    // Act & Assert
    expect(describeReturnTerms(item, TODAY)).toEqual(['12% em 12 meses']);
  });

  it('should_mark_the_past_return_as_a_loss_when_the_fund_fell', () => {
    // Arrange
    const item = { ...ITEM, lastTwelveMonths: { percent: -8.3, cdiPercent: -60.8 } };
    // Act & Assert
    expect(describeReturnTerms(item, TODAY)).toEqual([{ loss: '−8,3% em 12 meses' }]);
  });

  it('should_be_empty_when_nothing_is_known', () => {
    // Arrange & Act & Assert
    expect(describeReturnTerms(ITEM, TODAY)).toEqual([]);
  });
});

describe('describeMarketRates', () => {
  const CDI = { annualPercent: 13.65, date: '2026-12-24' };
  const IPCA = { twelveMonthsPercent: 4.83, month: '2026-11' };

  it('should_date_each_index_when_both_are_stored', () => {
    // Arrange & Act
    const terms = describeMarketRates({ cdi: CDI, ipca: IPCA });
    // Assert
    expect(terms).toEqual([
      'CDI: 13,65% a.a. em 24/12/2026',
      'IPCA: 4,83% em 12 meses, até nov. 2026',
    ]);
  });

  it('should_have_only_the_stored_index_when_the_other_is_missing', () => {
    // Arrange & Act
    const terms = describeMarketRates({ cdi: CDI, ipca: null });
    // Assert
    expect(terms).toEqual(['CDI: 13,65% a.a. em 24/12/2026']);
  });

  it('should_be_empty_when_no_index_is_stored', () => {
    // Arrange & Act & Assert
    expect(describeMarketRates({ cdi: null, ipca: null })).toEqual([]);
  });
});

describe('describePositions', () => {
  it('should_use_singular_when_there_is_one_position_in_one_institution', () => {
    // Arrange & Act
    const text = describePositions(1, 1);
    // Assert
    expect(text).toBe('1 posição em 1 instituição');
  });

  it('should_use_plural_when_there_are_several', () => {
    // Arrange & Act
    const text = describePositions(12, 3);
    // Assert
    expect(text).toBe('12 posições em 3 instituições');
  });
});

describe('describeClosedPositions', () => {
  it.each([
    [1, '1 posição zerada não aparece na lista'],
    [3, '3 posições zeradas não aparecem na lista'],
  ])('should_describe_%i_closed_positions', (count, expected) => {
    // Arrange & Act
    const text = describeClosedPositions(count);
    // Assert
    expect(text).toBe(expected);
  });
});
