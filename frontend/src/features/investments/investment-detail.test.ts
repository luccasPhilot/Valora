import { describe, expect, it } from 'vitest';

import { position } from '../../../test/helpers/investments';
import { detailFactsOf, statementLinesOf } from './investment-detail';

const TODAY = '2026-12-28';

describe('statementLinesOf', () => {
  it('should_split_the_gain_from_each_tax_when_the_bank_sends_all_the_amounts', () => {
    // Arrange
    const item = position({
      balanceCents: 988000,
      grossCents: 1010000,
      incomeTaxCents: 20000,
      iofCents: 2000,
    });
    // Act
    const lines = statementLinesOf(item, 900000);
    // Assert
    expect(lines).toEqual([
      { label: 'Rendimento bruto', cents: 110000, kind: 'result' },
      { label: 'Imposto de renda', cents: -20000, kind: 'flow' },
      { label: 'IOF', cents: -2000, kind: 'flow' },
    ]);
  });

  it('should_leave_the_taxes_out_when_they_are_zero_or_unknown', () => {
    // Arrange
    const item = position({ balanceCents: 1010000, grossCents: 1010000, incomeTaxCents: 0 });
    // Act
    const lines = statementLinesOf(item, 900000);
    // Assert
    expect(lines).toEqual([{ label: 'Rendimento bruto', cents: 110000, kind: 'result' }]);
  });

  it.each([
    [998, []],
    [997, [{ label: 'Outros descontos', cents: -3, kind: 'flow' }]],
  ])('should_ignore_only_two_cents_of_leftover_when_the_net_is_%i', (balanceCents, expected) => {
    // Arrange
    const item = position({ balanceCents, grossCents: 1000 });
    // Act
    const [, ...discounts] = statementLinesOf(item, 900);
    // Assert
    expect(discounts).toEqual(expected);
  });

  it('should_show_only_the_final_gain_when_the_gross_value_is_unknown', () => {
    // Arrange
    const item = position({ balanceCents: 2500000 });
    // Act
    const lines = statementLinesOf(item, 2400000);
    // Assert
    expect(lines).toEqual([{ label: 'Rendimento', cents: 100000, kind: 'result' }]);
  });
});

describe('detailFactsOf', () => {
  it('should_list_the_contract_in_reading_order_when_the_bank_sends_everything', () => {
    // Arrange
    const item = position({
      contractedRate: { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null },
      annualRatePercent: 15.11,
      purchaseDate: '2025-09-17',
      dueDate: '2029-09-17',
      issuerName: 'Banco Azul S.A.',
    });
    // Act
    const facts = detailFactsOf(item, TODAY);
    // Assert
    expect(facts).toEqual([
      { label: 'Taxa contratada', value: '110% do CDI' },
      { label: 'Rende', value: '15,11% a.a.' },
      { label: 'Comprado em', value: '17/09/2025' },
      { label: 'Vence em', value: '17/09/2029' },
      { label: 'Emissor', value: 'Banco Azul S.A.' },
    ]);
  });

  it('should_say_that_the_title_is_over_when_the_due_date_passed', () => {
    // Arrange
    const item = position({ dueDate: '2026-12-27' });
    // Act
    const facts = detailFactsOf(item, TODAY);
    // Assert
    expect(facts).toEqual([{ label: 'Venceu em', value: '27/12/2026' }]);
  });

  it('should_not_compare_the_fund_with_the_cdi_when_the_cdi_of_the_period_is_unknown', () => {
    // Arrange
    const item = position({ lastTwelveMonths: { percent: 12, cdiPercent: null } });
    // Act
    const facts = detailFactsOf(item, TODAY);
    // Assert
    expect(facts).toEqual([{ label: 'Rendeu', value: '12% em 12 meses' }]);
  });

  it('should_not_compare_the_fund_with_the_cdi_when_it_lost_value', () => {
    // Arrange
    const item = position({ lastTwelveMonths: { percent: -8.3, cdiPercent: -58.6 } });
    // Act
    const facts = detailFactsOf(item, TODAY);
    // Assert
    expect(facts).toEqual([{ label: 'Rendeu', value: { loss: '−8,3% em 12 meses' } }]);
  });

  it('should_be_empty_when_the_bank_sends_no_contract_data', () => {
    // Arrange & Act & Assert
    expect(detailFactsOf(position(), TODAY)).toEqual([]);
  });
});
