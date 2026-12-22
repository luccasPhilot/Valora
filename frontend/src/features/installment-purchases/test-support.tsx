import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';

import { HideValuesButton } from '@/components/hide-values-button';
import { HideValuesProvider } from '@/components/hide-values-provider';

import { errorResponse, type RouteHandler, stubRoutes } from '../../../test/helpers/stub-routes';
import { NewTransactionProvider } from '../transactions/new-transaction/new-transaction-provider';
import {
  ACCOUNT,
  accountsResponse,
  CATEGORIES,
  fixture,
  GROCERIES,
} from '../transactions/test-support';
import { Component as InstallmentPurchasesPage } from './installment-purchases-page';

// O cenário de dezembro da spec: 3 x R$ 130,68 comprados em 17/12/2026, sem parcela paga.

export const GOLD_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const BLACK_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const PURCHASE_ID = '00000000-0000-4000-8000-000000000001';

const GOLD = { id: GOLD_ID, name: 'GOLD', lastDigits: '1967', brandId: null };
const FINISHED_ID_START = 100;

export function purchase(overrides: Record<string, unknown> = {}) {
  return {
    id: PURCHASE_ID,
    description: 'MC SURPREENDA',
    card: GOLD,
    merchantBrandId: null,
    category: { id: GROCERIES.id, name: 'Mercado', icon: 'shopping-cart', kind: 'expense' },
    status: 'active',
    purchaseDate: '2026-12-17',
    installmentCents: 13068,
    totalCents: 39204,
    paidCents: 0,
    remainingCents: 39204,
    paidCount: 0,
    currentNumber: 1,
    installmentTotal: 3,
    lastMonth: '2027-03-01',
    ...overrides,
  };
}

/** Várias compras com descrições e ids próprios: "Compra 1", "Compra 2"... */
export function purchases(count: number, overrides: Record<string, unknown> = {}) {
  return Array.from({ length: count }, (_, index) =>
    purchase({
      id: `00000000-0000-4000-8000-${String(FINISHED_ID_START + index).padStart(12, '0')}`,
      description: `Compra ${String(index + 1)}`,
      ...overrides,
    }),
  );
}

export function installment(number: number, overrides: Record<string, unknown> = {}) {
  return {
    number,
    amountCents: 13068,
    status: 'projected',
    isPaid: false,
    billMonth: `2027-0${String(number)}-01`,
    isEstimated: true,
    date: `2027-0${String(number)}-17`,
    transactionId: null,
    ...overrides,
  };
}

export const CURRENT_INSTALLMENT = installment(1, {
  status: 'received',
  date: '2026-12-17',
  transactionId: PURCHASE_ID,
});

export function detail(overrides: Record<string, unknown> = {}) {
  return {
    ...purchase(),
    installments: [CURRENT_INSTALLMENT, installment(2), installment(3)],
    ...overrides,
  };
}

export function summary(overrides: Record<string, unknown> = {}) {
  return {
    months: [
      { month: '2027-01-01', totalCents: 13068 },
      { month: '2027-02-01', totalCents: 13068 },
      { month: '2027-03-01', totalCents: 13068 },
    ],
    remainingCents: 39204,
    activeCount: 1,
    lastMonth: '2027-03-01',
    cards: [{ ...GOLD, remainingCents: 39204, creditLimitCents: 386000, limitPercent: 10.2 }],
    ...overrides,
  };
}

export const EMPTY_SUMMARY = summary({
  months: [],
  remainingCents: 0,
  activeCount: 0,
  lastMonth: null,
  cards: [],
});

export function purchasePage(items: unknown[], total = items.length, page = 1): Response {
  return Response.json({ items, pagination: { page, limit: 30, total } });
}

interface Lists {
  readonly active?: RouteHandler;
  readonly finished?: RouteHandler;
}

export function listRoute({ active, finished }: Lists): RouteHandler {
  const none: RouteHandler = () => purchasePage([]);
  return (url, init) => {
    const handler = url.searchParams.get('status') === 'finished' ? finished : active;
    return (handler ?? none)(url, init);
  };
}

export const LIST_ROUTE = 'GET /api/v1/installment-purchases';
export const SUMMARY_ROUTE = 'GET /api/v1/installment-purchases/summary';
export const DETAIL_ROUTE = `GET /api/v1/installment-purchases/${PURCHASE_ID}`;
export const TRANSACTION_ROUTE = `GET /api/v1/transactions/${PURCHASE_ID}`;

/** A tela com uma compra em andamento; cada teste troca a rota que quiser. */
export function stubPurchases(overrides: Record<string, RouteHandler> = {}) {
  const card = { ...ACCOUNT, type: 'credit_card' };
  return stubRoutes({
    'GET /api/v1/accounts': () =>
      accountsResponse([
        ACCOUNT,
        { ...card, id: GOLD_ID, name: 'GOLD', lastDigits: '1967' },
        { ...card, id: BLACK_ID, name: 'BLACK', lastDigits: '4321' },
      ]),
    'GET /api/v1/categories': () => Response.json({ items: CATEGORIES }),
    [LIST_ROUTE]: listRoute({ active: () => purchasePage([purchase()]) }),
    [SUMMARY_ROUTE]: () => Response.json(summary()),
    [DETAIL_ROUTE]: () => Response.json(detail()),
    [TRANSACTION_ROUTE]: () =>
      Response.json(
        fixture(1, {
          description: 'MC SURPREENDA',
          amountCents: -13068,
          installmentNumber: 1,
          installmentTotal: 3,
          installmentPurchaseId: PURCHASE_ID,
        }),
      ),
    ...overrides,
  });
}

export function failure(): Response {
  return errorResponse(500, 'INTERNAL_ERROR');
}

function CurrentSearch() {
  return <output aria-label="Busca do endereço">{useLocation().search}</output>;
}

export function renderPurchases(path = '/parcelamentos') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <HideValuesProvider>
        <MemoryRouter initialEntries={[path]}>
          <NewTransactionProvider>
            <HideValuesButton />
            <CurrentSearch />
            <InstallmentPurchasesPage />
          </NewTransactionProvider>
        </MemoryRouter>
      </HideValuesProvider>
    </QueryClientProvider>,
  );
}
