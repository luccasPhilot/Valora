import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { detail, DETAIL_ROUTE, PURCHASE_ID } from '../installment-purchases/test-support';
import { fixture, pageResponse, renderPage, stubApi } from './test-support';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T15:00:00Z') });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function openInstallment(installmentPurchaseId: string | null) {
  const installment = fixture(1, {
    date: '2026-12-17',
    description: 'MC SURPREENDA',
    amountCents: installmentPurchaseId ? -13068 : 13068,
    installmentNumber: 1,
    installmentTotal: 3,
    installmentPurchaseId,
  });
  stubApi({
    'GET /api/v1/transactions': () => pageResponse([installment]),
    [DETAIL_ROUTE]: () => Response.json(detail()),
  });
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: /MC SURPREENDA/ }));
  return screen.findByRole('dialog', { name: 'Detalhes da transação' });
}

describe('compra parcelada a partir da transação', () => {
  it('should_open_the_purchase_when_the_transaction_is_one_of_its_installments', async () => {
    // Arrange
    const panel = await openInstallment(PURCHASE_ID);
    // Act
    await userEvent.click(within(panel).getByRole('button', { name: 'Ver compra parcelada' }));
    // Assert
    const purchasePanel = await screen.findByRole('dialog', { name: 'Compra parcelada' });
    expect(await within(purchasePanel).findByText('− R$ 392,04')).toBeVisible();
  });

  it('should_go_back_to_the_transaction_when_its_installment_is_chosen_in_the_purchase', async () => {
    // Arrange
    const panel = await openInstallment(PURCHASE_ID);
    await userEvent.click(within(panel).getByRole('button', { name: 'Ver compra parcelada' }));
    // Act
    await userEvent.click(await screen.findByRole('button', { name: /^Parcela 1/ }));
    // Assert
    expect(await screen.findByRole('dialog', { name: 'Detalhes da transação' })).toBeVisible();
  });

  it('should_show_the_installment_only_as_text_when_the_transaction_has_no_purchase', async () => {
    // Arrange & Act
    const panel = await openInstallment(null);
    // Assert
    expect(panel).toHaveTextContent('Parcela1 de 3');
    expect(
      within(panel).queryByRole('button', { name: 'Ver compra parcelada' }),
    ).not.toBeInTheDocument();
  });
});
