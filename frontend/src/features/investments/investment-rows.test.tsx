import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InvestmentItem } from '@/lib/api/investments';

import { group, overviewOf, position } from '../../../test/helpers/investments';
import { findOnlyRow, INVESTMENTS_ROUTE, renderInvestments, TODAY } from './test-support';

const SECOND_ID = '00000000-0000-4000-8000-000000000002';
const CDI_PLUS_5 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };

function percentOfCdi(indexerPercent: number) {
  return { indexer: 'CDI', indexerPercent, fixedAnnualPercent: null };
}

function renderPositions(items: InvestmentItem[]) {
  const overview = overviewOf([group('FIXED_INCOME', items)]);
  renderInvestments({ [INVESTMENTS_ROUTE]: () => Response.json(overview) });
}

function renderRow(item: InvestmentItem): Promise<HTMLElement> {
  renderPositions([item]);
  return findOnlyRow('Renda fixa');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('linhas das posições', () => {
  it('should_tell_two_cdbs_apart_by_rate_and_due_date_when_they_have_the_same_name', async () => {
    // Arrange
    const cdbs = [
      position({
        contractedRate: percentOfCdi(100),
        annualRatePercent: 13.65,
        dueDate: '2027-04-10',
      }),
      position({
        id: SECOND_ID,
        contractedRate: percentOfCdi(110),
        annualRatePercent: 15.11,
        dueDate: '2029-09-17',
      }),
    ];
    // Act
    renderPositions(cdbs);
    // Assert
    const card = await screen.findByRole('region', { name: 'Renda fixa' });
    const [first, second] = within(card).getAllByRole('listitem');
    expect(first).toHaveTextContent('100% do CDI 13,65% a.a. Vence em abr. 2027');
    expect(second).toHaveTextContent('110% do CDI 15,11% a.a. Vence em set. 2029');
  });

  it('should_show_a_loss_with_the_minus_sign_in_red_when_the_position_fell', async () => {
    // Arrange
    const fallen = position({ appliedCents: 104167, gain: { cents: -4167, percent: -4 } });
    // Act
    const row = await renderRow(fallen);
    // Assert
    expect(within(row).getByText('− 4%')).toHaveClass('text-destructive');
  });

  it('should_show_the_twelve_months_of_a_fund_in_red_when_it_lost_value', async () => {
    // Arrange
    const fund = position({ lastTwelveMonths: { percent: -8.3, cdiPercent: null } });
    // Act
    const row = await renderRow(fund);
    // Assert
    expect(within(row).getByText('−8,3% em 12 meses')).toHaveClass('text-destructive');
  });

  it('should_show_the_twelve_months_of_a_fund_in_the_normal_color_when_it_gained_value', async () => {
    // Arrange
    const fund = position({ lastTwelveMonths: { percent: 12, cdiPercent: null } });
    // Act
    const row = await renderRow(fund);
    // Assert
    expect(within(row).getByText('12% em 12 meses')).not.toHaveClass('text-destructive');
  });

  it('should_show_a_gain_with_the_plus_sign_in_green_when_the_position_grew', async () => {
    // Arrange
    const grown = position({ appliedCents: 90909, gain: { cents: 9091, percent: 10 } });
    // Act
    const row = await renderRow(grown);
    // Assert
    expect(within(row).getByText('+ 10%')).toHaveClass('text-positive');
  });

  it('should_have_only_the_origin_and_the_value_when_the_position_has_no_rate', async () => {
    // Arrange & Act
    const row = await renderRow(position());
    // Assert
    expect(row.textContent).toBe('CDB Banco AzulCDB · Banco AzulR$ 1.000,00');
  });

  it('should_show_the_rate_the_due_date_and_the_update_when_the_position_is_manual', async () => {
    // Arrange
    const manual = position({
      name: 'Oferta INCO',
      subtype: null,
      institutionName: 'INCO',
      source: 'manual',
      balanceUpdatedOn: '2026-12-20',
      contractedRate: CDI_PLUS_5,
      annualRatePercent: 19.33,
      dueDate: '2028-03-15',
    });
    // Act
    const row = await renderRow(manual);
    // Assert
    expect(within(row).getByText('Manual')).toBeVisible();
    expect(row).toHaveTextContent('CDI + 5% 19,33% a.a. Vence em mar. 2028');
    expect(row).toHaveTextContent('Atualizado em 20/12/2026');
  });

  it('should_say_that_it_is_over_without_the_yearly_rate_when_the_due_date_was_yesterday', async () => {
    // Arrange
    vi.setSystemTime(new Date('2028-03-16T13:00:00Z'));
    const over = position({ contractedRate: CDI_PLUS_5, dueDate: '2028-03-15' });
    // Act
    const row = await renderRow(over);
    // Assert
    expect(row).toHaveTextContent('CDI + 5% Venceu em mar. 2028');
    expect(row).not.toHaveTextContent('a.a.');
    expect(within(row).getByText('Venceu em mar. 2028')).not.toHaveClass('text-destructive');
  });

  it('should_keep_the_rates_and_the_percentages_when_values_are_hidden', async () => {
    // Arrange
    const row = await renderRow(
      position({
        contractedRate: percentOfCdi(108),
        appliedCents: 90909,
        gain: { cents: 9091, percent: 10 },
      }),
    );
    // Act
    await userEvent.click(screen.getByRole('button', { name: /ocultar valores/i }));
    // Assert
    expect(row).toHaveTextContent('R$ ••••');
    expect(row).not.toHaveTextContent('R$ 1.000,00');
    expect(row).toHaveTextContent('108% do CDI');
    expect(row).toHaveTextContent('+ 10%');
  });
});

describe('maiores posições', () => {
  it('should_show_the_contracted_rate_when_the_position_has_one', async () => {
    // Arrange
    const cdb = position({ contractedRate: percentOfCdi(110), annualRatePercent: 15.11 });
    // Act
    await renderRow(cdb);
    // Assert
    const ranking = screen.getByRole('region', { name: 'Maiores posições' });
    expect(ranking).toHaveTextContent('CDB · Banco Azul 110% do CDI');
  });

  it('should_show_only_the_origin_when_the_position_has_no_rate', async () => {
    // Arrange & Act
    await renderRow(position());
    // Assert
    const ranking = screen.getByRole('region', { name: 'Maiores posições' });
    const [row] = within(ranking).getAllByRole('listitem');
    expect(row).toHaveTextContent(/CDB · Banco Azul$/);
  });
});
