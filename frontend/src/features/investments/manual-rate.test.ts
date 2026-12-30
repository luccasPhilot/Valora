import { describe, expect, it } from 'vitest';

import { rateErrorOf, rateFormValuesOf, type RateKind, toContractedRate } from './manual-rate';

const FORMATS = [
  {
    rateKind: 'cdi_percent',
    ratePercent: '110',
    rate: { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null },
  },
  {
    rateKind: 'cdi_plus',
    ratePercent: '5',
    rate: { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 },
  },
  {
    rateKind: 'ipca_plus',
    ratePercent: '7,45',
    rate: { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 7.45 },
  },
  {
    rateKind: 'fixed',
    ratePercent: '12,5',
    rate: { indexer: null, indexerPercent: null, fixedAnnualPercent: 12.5 },
  },
] as const;

describe('toContractedRate', () => {
  it.each(FORMATS)(
    'should_use_the_format_of_the_api_when_the_kind_is_$rateKind',
    ({ rateKind, ratePercent, rate }) => {
      // Arrange & Act
      const converted = toContractedRate({ rateKind, ratePercent });
      // Assert
      expect(converted).toEqual(rate);
    },
  );

  it('should_accept_a_dot_when_the_percent_was_typed_with_it', () => {
    // Arrange & Act
    const rate = toContractedRate({ rateKind: 'fixed', ratePercent: ' 12.5 ' });
    // Assert
    expect(rate?.fixedAnnualPercent).toBe(12.5);
  });

  it('should_be_null_when_there_is_no_rate', () => {
    // Arrange & Act
    const rate = toContractedRate({ rateKind: 'none', ratePercent: '5' });
    // Assert
    expect(rate).toBeNull();
  });
});

describe('rateFormValuesOf', () => {
  it.each(FORMATS)(
    'should_open_the_saved_rate_in_the_form_when_the_kind_is_$rateKind',
    ({ rateKind, ratePercent, rate }) => {
      // Arrange & Act
      const values = rateFormValuesOf(rate);
      // Assert
      expect(values).toEqual({ rateKind, ratePercent });
    },
  );

  it('should_open_without_a_rate_when_none_was_saved', () => {
    // Arrange & Act
    const values = rateFormValuesOf(null);
    // Assert
    expect(values).toEqual({ rateKind: 'none', ratePercent: '' });
  });
});

describe('rateErrorOf', () => {
  it.each<[RateKind, string]>([
    ['none', ''],
    ['cdi_percent', '500'],
    ['cdi_plus', '0,01'],
    ['fixed', '100'],
  ])('should_have_no_error_when_%s_has_%s', (rateKind, ratePercent) => {
    // Arrange & Act
    const error = rateErrorOf({ rateKind, ratePercent });
    // Assert
    expect(error).toBeUndefined();
  });

  it.each<[RateKind, string, string]>([
    ['cdi_percent', ' ', 'Informe o percentual da taxa'],
    ['fixed', '12,345', 'Use só o número, com até duas casas: 12,5'],
    ['fixed', 'CDI', 'Use só o número, com até duas casas: 12,5'],
    ['fixed', '-5', 'Use só o número, com até duas casas: 12,5'],
    ['cdi_plus', '0', 'Use um percentual maior que zero e até 100'],
    ['fixed', '1500', 'Use um percentual maior que zero e até 100'],
    ['cdi_percent', '500,01', 'Use um percentual maior que zero e até 500'],
  ])('should_explain_the_error_when_%s_has_"%s"', (rateKind, ratePercent, message) => {
    // Arrange & Act
    const error = rateErrorOf({ rateKind, ratePercent });
    // Assert
    expect(error).toBe(message);
  });
});
