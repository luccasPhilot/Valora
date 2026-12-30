import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import { HideValuesButton } from '@/components/hide-values-button';
import { HideValuesProvider } from '@/components/hide-values-provider';

import { netWorthRoute } from '../../../test/helpers/net-worth';
import { type RouteHandler, stubRoutes } from '../../../test/helpers/stub-routes';
import { Component as InvestmentsPage } from './investments-page';

export const INVESTMENTS_ROUTE = 'GET /api/v1/investments';
export const TODAY = new Date('2026-12-28T13:00:00Z');

/** A tela com estas rotas. O patrimônio, que tem a própria consulta, responde o padrão. */
export function renderInvestments(routes: Record<string, RouteHandler>) {
  const fetchMock = stubRoutes({ ...netWorthRoute(), ...routes });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <HideValuesProvider>
        <MemoryRouter>
          <HideValuesButton />
          <InvestmentsPage />
        </MemoryRouter>
      </HideValuesProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

/** A linha da única posição de um tipo ("Renda fixa"). */
export async function findOnlyRow(typeLabel: string): Promise<HTMLElement> {
  const card = await screen.findByRole('region', { name: typeLabel });
  return within(card).getByRole('listitem');
}
