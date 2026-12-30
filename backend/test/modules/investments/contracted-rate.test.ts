import { describe, expect, it } from 'vitest';

import { toContractedRate } from '../../../src/modules/investments/contracted-rate.js';

describe('toContractedRate', () => {
  it.each([
    { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null },
    { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 7.45 },
    { indexer: null, indexerPercent: null, fixedAnnualPercent: 12.5 },
  ])(
    'should_return_the_rate_when_the_columns_are_$indexer $indexerPercent $fixedAnnualPercent',
    (columns) => {
      // Arrange
      // Act
      const rate = toContractedRate(columns);
      // Assert
      expect(rate).toEqual(columns);
    },
  );

  it('should_return_null_when_no_column_is_filled', () => {
    // Arrange
    const columns = { indexer: null, indexerPercent: null, fixedAnnualPercent: null };
    // Act
    const rate = toContractedRate(columns);
    // Assert
    expect(rate).toBeNull();
  });

  it('should_return_null_when_the_indexer_has_no_percent', () => {
    // Arrange: não dá para saber se é 100% do CDI ou outra coisa
    const columns = { indexer: 'CDI', indexerPercent: null, fixedAnnualPercent: 5 };
    // Act
    const rate = toContractedRate(columns);
    // Assert
    expect(rate).toBeNull();
  });

  it('should_return_null_when_there_is_a_percent_of_an_unknown_indexer', () => {
    // Arrange: 110% de algo que o banco não disse não pode virar um prefixado
    const columns = { indexer: null, indexerPercent: 110, fixedAnnualPercent: 5 };
    // Act
    const rate = toContractedRate(columns);
    // Assert
    expect(rate).toBeNull();
  });
});
