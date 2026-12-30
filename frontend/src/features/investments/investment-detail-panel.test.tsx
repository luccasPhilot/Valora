import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InvestmentItem } from '@/lib/api/investments';

import { group, overviewOf, position } from '../../../test/helpers/investments';
import { INVESTMENTS_ROUTE, renderInvestments, TODAY } from './test-support';

const CDB = position({
  balanceCents: 990000,
  percent: 24.6,
  contractedRate: { indexer: 'CDI', indexerPercent: 108, fixedAnnualPercent: null },
  annualRatePercent: 14.82,
  appliedCents: 900000,
  gain: { cents: 90000, percent: 10 },
  grossCents: 1010000,
  incomeTaxCents: 20000,
  iofCents: 0,
});

async function renderRow(item: InvestmentItem): Promise<HTMLElement> {
  const overview = overviewOf([group('FIXED_INCOME', [item])]);
  renderInvestments({ [INVESTMENTS_ROUTE]: () => Response.json(overview) });
  const card = await screen.findByRole('region', { name: 'Renda fixa' });
  return within(card).getByRole('button', { name: new RegExp(item.name) });
}

async function openDetail(item: InvestmentItem): Promise<HTMLElement> {
  await userEvent.click(await renderRow(item));
  return screen.findByRole('dialog', { name: item.name });
}

/** O valor de uma linha do painel, pelo rótulo ("Imposto de renda"). */
function valueOf(panel: HTMLElement, label: string) {
  return within(panel).getByText(label).nextElementSibling;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('InvestmentDetailPanel', () => {
  it('should_show_where_it_is_what_it_is_worth_and_the_contract_when_it_opens', async () => {
    // Arrange & Act
    const panel = await openDetail(CDB);
    // Assert
    expect(panel).toHaveAccessibleDescription('CDB · Banco Azul');
    expect(within(panel).getByText('24,6% da carteira')).toBeVisible();
    expect(valueOf(panel, 'Taxa contratada')).toHaveTextContent('108% do CDI');
    expect(valueOf(panel, 'Rende')).toHaveTextContent(/^14,82% a\.a\.$/);
  });

  it('should_spell_out_the_gain_from_the_applied_to_the_net_value_when_the_bank_sends_it', async () => {
    // Arrange & Act
    const panel = await openDetail(CDB);
    // Assert
    expect(valueOf(panel, 'Valor aplicado')).toHaveTextContent('R$ 9.000,00');
    expect(valueOf(panel, 'Rendimento bruto')).toHaveTextContent('+ R$ 1.100,00');
    expect(valueOf(panel, 'Imposto de renda')).toHaveTextContent('− R$ 200,00');
    expect(valueOf(panel, 'Valor líquido')).toHaveTextContent('R$ 9.900,00');
    expect(within(panel).queryByText('IOF')).toBeNull();
    expect(within(panel).queryByText('Outros descontos')).toBeNull();
  });

  it('should_show_the_loss_in_red_and_the_tax_in_the_normal_color_when_the_position_fell', async () => {
    // Arrange
    const fallen = position({
      balanceCents: 95000,
      appliedCents: 100000,
      gain: { cents: -5000, percent: -5 },
      grossCents: 96000,
      incomeTaxCents: 1000,
    });
    // Act
    const panel = await openDetail(fallen);
    // Assert
    expect(within(panel).getByText('− R$ 50,00').parentElement).toHaveClass('text-destructive');
    expect(within(panel).getByText('− R$ 40,00').parentElement).toHaveClass('text-destructive');
    const incomeTax = within(panel).getByText('− R$ 10,00');
    expect(incomeTax.parentElement).not.toHaveClass('text-destructive');
  });

  it('should_show_the_past_return_in_red_when_the_fund_fell_in_twelve_months', async () => {
    // Arrange
    const fund = position({
      name: 'Fundo Multi',
      lastTwelveMonths: { percent: -8.3, cdiPercent: null },
    });
    // Act
    const panel = await openDetail(fund);
    // Assert
    expect(within(panel).getByText('−8,3% em 12 meses')).toHaveClass('text-destructive');
  });

  it('should_show_the_leftover_as_outros_descontos_when_the_taxes_do_not_explain_the_net', async () => {
    // Arrange
    const item = position({
      balanceCents: 983000,
      appliedCents: 900000,
      gain: { cents: 83000, percent: 9.2 },
      grossCents: 1000000,
      incomeTaxCents: 15000,
      iofCents: 0,
    });
    // Act
    const panel = await openDetail(item);
    // Assert
    expect(valueOf(panel, 'Outros descontos')).toHaveTextContent('− R$ 20,00');
  });

  it('should_explain_the_missing_gain_when_a_fund_has_no_applied_value', async () => {
    // Arrange
    const fund = position({
      name: 'Fundo Multi',
      lastTwelveMonths: { percent: 12, cdiPercent: 85.7 },
    });
    // Act
    const panel = await openDetail(fund);
    // Assert
    expect(valueOf(panel, 'Rendeu')).toHaveTextContent('12% em 12 meses85,7% do CDI');
    expect(within(panel).getByText(/O banco não informa quanto foi aplicado/)).toBeVisible();
    expect(within(panel).queryByText('Valor aplicado')).toBeNull();
    expect(within(panel).queryByText('desde a aplicação')).toBeNull();
  });

  it('should_warn_that_received_interest_is_not_included_when_the_title_pays_it_along_the_way', async () => {
    // Arrange
    const cri = position({ ...CDB, name: 'CRI Exemplo', subtype: 'CRI', paysCoupon: true });
    // Act
    const panel = await openDetail(cri);
    // Assert
    expect(
      within(panel).getByText(/Os juros que você já recebeu caíram na sua conta e não entram/),
    ).toBeVisible();
  });

  it('should_say_which_ipca_the_yearly_rate_uses_when_the_title_follows_inflation', async () => {
    // Arrange
    const treasury = position({
      name: 'Tesouro IPCA',
      subtype: 'TREASURY',
      contractedRate: { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 7.45 },
      annualRatePercent: 12.63,
    });
    // Act
    const panel = await openDetail(treasury);
    // Assert
    expect(valueOf(panel, 'Taxa contratada')).toHaveTextContent('IPCA + 7,45%');
    expect(valueOf(panel, 'Rende')).toHaveTextContent('12,63% a.a.com o IPCA dos últimos 12 meses');
  });

  it('should_return_the_focus_to_the_opened_row_when_it_closes', async () => {
    // Arrange
    const row = await renderRow(CDB);
    await userEvent.click(row);
    const panel = await screen.findByRole('dialog', { name: CDB.name });
    // Act
    await userEvent.click(within(panel).getByRole('button', { name: 'Fechar' }));
    // Assert
    await waitFor(() => expect(row).toHaveFocus());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('should_mask_the_reais_but_keep_the_rates_when_values_are_hidden', async () => {
    // Arrange
    const row = await renderRow(CDB);
    await userEvent.click(screen.getByRole('button', { name: /ocultar valores/i }));
    // Act
    await userEvent.click(row);
    // Assert
    const panel = await screen.findByRole('dialog', { name: CDB.name });
    expect(panel).not.toHaveTextContent(/R\$ \d/);
    expect(valueOf(panel, 'Valor aplicado')).toHaveTextContent('R$ ••••');
    expect(valueOf(panel, 'Taxa contratada')).toHaveTextContent('108% do CDI');
    expect(within(panel).getByText('24,6% da carteira')).toBeVisible();
  });
});
