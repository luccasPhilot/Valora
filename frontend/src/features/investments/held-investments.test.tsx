import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { HideValuesProvider } from '@/components/hide-values-provider';

import {
  NO_MARKET_RATES,
  NO_PORTFOLIO_RETURNS,
  NO_POSITION_RETURNS,
} from '../../../test/helpers/investments';
import { netWorthRoute } from '../../../test/helpers/net-worth';
import { errorResponse, type RouteHandler, stubRoutes } from '../../../test/helpers/stub-routes';
import { Component as InvestmentsPage } from './investments-page';

const CONNECTION_ID = '00000000-0000-4000-8000-000000000001';
const REDEMPTION_ROUTE = `POST /api/v1/connections/${CONNECTION_ID}/investments-redemption`;
const NOTICE_TEXT = '8 investimentos do Inter não vieram. Mostrando os valores de 25/12/2026.';
const HELD_INTER = {
  connectionId: CONNECTION_ID,
  institutionName: 'Inter',
  positionsCount: 8,
  valuesDate: '2026-12-25',
};
const FIXED_INCOME = {
  type: 'FIXED_INCOME',
  totalCents: 500000,
  percent: 100,
  items: [
    {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'CDB Inter',
      subtype: 'CDB',
      balanceCents: 500000,
      percent: 100,
      institutionName: 'Inter',
      source: 'open_finance',
      balanceUpdatedOn: null,
      ...NO_POSITION_RETURNS,
    },
  ],
};

const HELD_OVERVIEW = {
  totals: { totalCents: 500000, positionsCount: 1, closedCount: 0, ...NO_PORTFOLIO_RETURNS },
  marketRates: NO_MARKET_RATES,
  groups: [FIXED_INCOME],
  heldConnections: [HELD_INTER],
};
const REDEEMED_OVERVIEW = {
  totals: { totalCents: 0, positionsCount: 0, closedCount: 1, ...NO_PORTFOLIO_RETURNS },
  marketRates: NO_MARKET_RATES,
  groups: [],
  heldConnections: [],
};

function renderPage(routes: Record<string, RouteHandler>) {
  stubRoutes({ ...netWorthRoute(), ...routes });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <HideValuesProvider>
        <MemoryRouter>
          <InvestmentsPage />
        </MemoryRouter>
      </HideValuesProvider>
    </QueryClientProvider>,
  );
}

async function openConfirmation(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: 'Resgatei tudo' }));
  return screen.findByRole('dialog', { name: 'Resgatou tudo do Inter?' });
}

describe('HeldInvestments', () => {
  it('should_say_which_day_the_values_are_from_and_keep_the_positions_when_a_bank_is_held', async () => {
    // Arrange
    // Act
    renderPage({ 'GET /api/v1/investments': () => Response.json(HELD_OVERVIEW) });
    // Assert
    expect(await screen.findByText(NOTICE_TEXT)).toBeVisible();
    expect(await screen.findByRole('region', { name: 'Renda fixa' })).toHaveTextContent(
      'CDB Inter',
    );
  });

  it('should_use_the_singular_when_only_one_investment_is_missing', async () => {
    // Arrange
    const heldConnections = [{ ...HELD_INTER, positionsCount: 1 }];
    renderPage({
      'GET /api/v1/investments': () => Response.json({ ...HELD_OVERVIEW, heldConnections }),
    });
    // Act
    const dialog = await openConfirmation();
    // Assert
    expect(
      screen.getByText('1 investimento do Inter não veio. Mostrando o valor de 25/12/2026.'),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('O investimento que não veio vai a zero no Valora.');
  });

  it('should_say_how_many_go_to_zero_and_that_the_others_stay_when_asking_to_confirm', async () => {
    // Arrange
    renderPage({ 'GET /api/v1/investments': () => Response.json(HELD_OVERVIEW) });
    // Act
    const dialog = await openConfirmation();
    // Assert
    expect(dialog).toHaveTextContent(
      'Os 8 investimentos que não vieram vão a zero no Valora. Os outros do Inter continuam.',
    );
  });

  it('should_not_show_the_notice_when_every_bank_sent_its_investments', async () => {
    // Arrange
    // Act
    renderPage({
      'GET /api/v1/investments': () => Response.json({ ...HELD_OVERVIEW, heldConnections: [] }),
    });
    // Assert
    await screen.findByRole('region', { name: 'Renda fixa' });
    expect(screen.queryByRole('button', { name: 'Resgatei tudo' })).not.toBeInTheDocument();
  });

  it('should_remove_the_positions_and_the_notice_when_the_redemption_is_confirmed', async () => {
    // Arrange
    let isRedeemed = false;
    renderPage({
      'GET /api/v1/investments': () =>
        Response.json(isRedeemed ? REDEEMED_OVERVIEW : HELD_OVERVIEW),
      [REDEMPTION_ROUTE]: () => {
        isRedeemed = true;
        return new Response(null, { status: 204 });
      },
    });
    const dialog = await openConfirmation();
    // Act
    await userEvent.click(within(dialog).getByRole('button', { name: 'Resgatei tudo' }));
    // Assert
    expect(await screen.findByText('Investimentos mantidos do Inter zerados')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(NOTICE_TEXT)).not.toBeInTheDocument());
    expect(screen.queryByText('CDB Inter')).not.toBeInTheDocument();
  });

  it('should_not_call_the_api_when_the_confirmation_is_cancelled', async () => {
    // Arrange
    const redeem = vi.fn(() => new Response(null, { status: 204 }));
    renderPage({
      'GET /api/v1/investments': () => Response.json(HELD_OVERVIEW),
      [REDEMPTION_ROUTE]: redeem,
    });
    const dialog = await openConfirmation();
    // Act
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(redeem).not.toHaveBeenCalled();
    expect(screen.getByText(NOTICE_TEXT)).toBeVisible();
  });

  it('should_keep_the_confirmation_open_with_the_error_when_the_api_fails', async () => {
    // Arrange
    renderPage({
      'GET /api/v1/investments': () => Response.json(HELD_OVERVIEW),
      [REDEMPTION_ROUTE]: () => errorResponse(500, 'INTERNAL_ERROR'),
    });
    const dialog = await openConfirmation();
    // Act
    await userEvent.click(within(dialog).getByRole('button', { name: 'Resgatei tudo' }));
    // Assert
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Não foi possível confirmar o resgate. Tente de novo.',
    );
  });

  it('should_drop_the_confirmation_and_the_notice_when_the_bank_came_back_meanwhile', async () => {
    // Arrange
    let isBack = false;
    renderPage({
      'GET /api/v1/investments': () =>
        Response.json({ ...HELD_OVERVIEW, heldConnections: isBack ? [] : [HELD_INTER] }),
      [REDEMPTION_ROUTE]: () => {
        isBack = true;
        return errorResponse(409, 'CONFLICT');
      },
    });
    const dialog = await openConfirmation();
    // Act
    await userEvent.click(within(dialog).getByRole('button', { name: 'Resgatei tudo' }));
    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText(NOTICE_TEXT)).not.toBeInTheDocument();
    expect(screen.getAllByText('CDB Inter').length).toBeGreaterThan(0);
  });
});
