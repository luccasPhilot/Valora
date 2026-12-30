import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { group, overviewOf, position } from '../../../test/helpers/investments';
import { INVESTMENTS_ROUTE, renderInvestments } from './test-support';

const CDBS = group('FIXED_INCOME', [position({ balanceCents: 1500000 })]);
const FUNDS = group('MUTUAL_FUND', [
  position({ name: 'Fundo Multi', lastTwelveMonths: { percent: 12, cdiPercent: 85.7 } }),
]);
const PARTIAL_RATE = { percent: 14.14, cdiPercent: 103.3, coveragePercent: 75 };
const PARTIAL_GAIN = { cents: 100000, percent: 7.1, coveragePercent: 75 };

async function renderHero(overview: ReturnType<typeof overviewOf>): Promise<HTMLElement> {
  renderInvestments({ [INVESTMENTS_ROUTE]: () => Response.json(overview) });
  return screen.findByRole('region', { name: 'Investimentos' });
}

/** Um número do cartão com a explicação dele, pelo nome que só o leitor de tela lê ("Rende por ano"). */
function figureOf(hero: HTMLElement, label: string) {
  return within(hero).getByText(label).nextElementSibling;
}

describe('PortfolioReturns', () => {
  it('should_say_how_much_of_the_portfolio_each_number_considers_when_the_coverage_is_partial', async () => {
    // Arrange
    const totals = { annualRate: PARTIAL_RATE, gain: PARTIAL_GAIN };
    // Act
    const hero = await renderHero(overviewOf([CDBS, FUNDS], { totals }));
    // Assert
    const yearlyRate = figureOf(hero, 'Rende por ano');
    expect(yearlyRate).toHaveTextContent('14,14% a.a.103,3% do CDI Bruto');
    expect(yearlyRate).toHaveTextContent('Considera 75% da carteira');
    const gain = figureOf(hero, 'Já rendeu');
    expect(gain).toHaveTextContent('+ R$ 1.000,00');
    expect(gain).toHaveTextContent('+ 7,1% desde a aplicação');
    expect(gain).toHaveTextContent('Considera 75% da carteira');
  });

  it('should_name_each_number_only_for_screen_readers_when_the_text_already_explains_it', async () => {
    // Arrange
    const totals = { annualRate: PARTIAL_RATE, gain: PARTIAL_GAIN };
    // Act
    const hero = await renderHero(overviewOf([CDBS, FUNDS], { totals }));
    // Assert
    expect(within(hero).getByText('Rende por ano')).toHaveClass('sr-only');
    expect(within(hero).getByText('Já rendeu')).toHaveClass('sr-only');
  });

  it('should_not_mention_the_coverage_when_every_position_is_considered', async () => {
    // Arrange
    const totals = {
      annualRate: { ...PARTIAL_RATE, coveragePercent: 100 },
      gain: { ...PARTIAL_GAIN, coveragePercent: 100 },
    };
    // Act
    const hero = await renderHero(overviewOf([CDBS], { totals }));
    // Assert
    expect(figureOf(hero, 'Rende por ano')).toHaveTextContent('14,14%');
    expect(within(hero).queryByText(/Considera/)).toBeNull();
  });

  it('should_leave_both_numbers_out_and_keep_the_screen_when_there_are_only_funds', async () => {
    // Arrange & Act
    const hero = await renderHero(overviewOf([FUNDS]));
    // Assert
    expect(within(hero).queryByText('Rende por ano')).toBeNull();
    expect(within(hero).queryByText('Já rendeu')).toBeNull();
    expect(screen.getByRole('region', { name: 'Fundos' })).toHaveTextContent('12% em 12 meses');
  });

  it('should_show_only_the_yearly_rate_when_no_applied_value_is_known', async () => {
    // Arrange
    const totals = { annualRate: PARTIAL_RATE };
    // Act
    const hero = await renderHero(overviewOf([CDBS], { totals }));
    // Assert
    expect(figureOf(hero, 'Rende por ano')).toHaveTextContent('14,14%');
    expect(within(hero).queryByText('Já rendeu')).toBeNull();
  });

  it('should_show_the_loss_in_red_with_the_minus_sign_when_the_portfolio_lost_money', async () => {
    // Arrange
    const totals = { gain: { cents: -40000, percent: -4, coveragePercent: 100 } };
    // Act
    const hero = await renderHero(overviewOf([CDBS], { totals }));
    // Assert
    expect(figureOf(hero, 'Já rendeu')).toHaveTextContent('− 4% desde a aplicação');
    expect(within(hero).getByText('− R$ 400,00').parentElement).toHaveClass('text-destructive');
    expect(within(hero).getByText('− 4%')).toHaveClass('text-destructive');
  });

  it('should_show_a_gain_in_green_when_the_portfolio_made_money', async () => {
    // Arrange & Act
    const hero = await renderHero(overviewOf([CDBS], { totals: { gain: PARTIAL_GAIN } }));
    // Assert
    expect(within(hero).getByText('+ 7,1%')).toHaveClass('text-positive');
  });

  it('should_date_the_indexes_when_they_are_stored', async () => {
    // Arrange
    const marketRates = {
      cdi: { annualPercent: 13.65, date: '2026-12-24' },
      ipca: { twelveMonthsPercent: 4.83, month: '2026-11' },
    };
    // Act
    const hero = await renderHero(overviewOf([CDBS], { marketRates }));
    // Assert
    expect(within(hero).getByText('CDI: 13,65% a.a. em 24/12/2026')).toBeVisible();
    expect(within(hero).getByText('IPCA: 4,83% em 12 meses, até nov. 2026')).toBeVisible();
  });

  it('should_keep_the_gain_and_leave_the_indexes_out_when_they_are_not_stored_yet', async () => {
    // Arrange
    const totals = { annualRate: { ...PARTIAL_RATE, cdiPercent: null }, gain: PARTIAL_GAIN };
    // Act
    const hero = await renderHero(overviewOf([CDBS], { totals }));
    // Assert
    expect(figureOf(hero, 'Já rendeu')).toHaveTextContent('+ R$ 1.000,00');
    expect(figureOf(hero, 'Rende por ano')).toHaveTextContent('14,14% a.a.Bruto');
    expect(within(hero).queryByText(/CDI|IPCA/)).toBeNull();
  });

  it('should_mask_the_reais_but_keep_the_percentages_when_values_are_hidden', async () => {
    // Arrange
    const totals = { annualRate: PARTIAL_RATE, gain: PARTIAL_GAIN };
    const hero = await renderHero(overviewOf([CDBS], { totals }));
    // Act
    await userEvent.click(screen.getByRole('button', { name: /ocultar valores/i }));
    // Assert
    expect(hero).not.toHaveTextContent(/R\$ \d/);
    expect(figureOf(hero, 'Já rendeu')).toHaveTextContent('+ 7,1% desde a aplicação');
    expect(figureOf(hero, 'Rende por ano')).toHaveTextContent('14,14%');
  });
});
