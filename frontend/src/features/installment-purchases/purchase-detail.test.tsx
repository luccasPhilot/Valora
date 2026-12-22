import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorResponse, type RouteHandler } from '../../../test/helpers/stub-routes';
import {
  CURRENT_INSTALLMENT,
  detail,
  DETAIL_ROUTE,
  failure,
  installment,
  renderPurchases,
  stubPurchases,
  TRANSACTION_ROUTE,
} from './test-support';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openPurchase(overrides: Record<string, RouteHandler> = {}) {
  stubPurchases(overrides);
  renderPurchases();
  await userEvent.click(await screen.findByRole('button', { name: /MC SURPREENDA/ }));
  return screen.findByRole('dialog', { name: 'Compra parcelada' });
}

describe('PurchaseDetail', () => {
  it('should_show_the_total_as_an_expense_and_the_purchase_data_when_opened', async () => {
    // Arrange & Act
    const panel = await openPurchase();
    // Assert
    expect(await within(panel).findByText('− R$ 392,04')).toBeVisible();
    expect(panel).toHaveTextContent('3x de R$ 130,68 · parcela 1 de 3');
    expect(panel).toHaveTextContent('Comprada em 17/12/2026');
    expect(panel).toHaveTextContent('CategoriaMercado');
    expect(panel).toHaveTextContent('CartãoGOLD final 1967');
  });

  it('should_announce_how_many_installments_are_paid_when_opened', async () => {
    // Arrange & Act
    const panel = await openPurchase();
    // Assert
    const progress = await within(panel).findByRole('progressbar', { name: 'Parcelas pagas' });
    expect(progress).toHaveAttribute('aria-valuetext', '0 de 3');
    expect(panel).toHaveTextContent('Pago R$ 0,00');
    expect(panel).toHaveTextContent('Falta R$ 392,04');
  });

  it('should_list_every_installment_with_its_bill_and_status_when_opened', async () => {
    // Arrange
    const installments = [
      installment(1, { status: 'before_history', isPaid: true, billMonth: null, date: null }),
      installment(2, { status: 'received', isPaid: true, isEstimated: false }),
      { ...CURRENT_INSTALLMENT, number: 3, billMonth: '2027-03-01', isEstimated: false },
      installment(4),
    ];
    // Act
    const panel = await openPurchase({
      [DETAIL_ROUTE]: () => Response.json(detail({ installments, currentNumber: 3 })),
    });
    // Assert
    const rows = await within(panel).findAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Parcela 1Antes do históricoR$ 130,68Paga',
      'Parcela 2Fatura de fev. 2027R$ 130,68Paga',
      'Parcela 3Fatura de mar. 2027R$ 130,68Na fatura',
      'Parcela 4Fatura de abr. 2027 · estimadaR$ 130,68Prevista',
    ]);
  });

  it('should_show_an_icon_next_to_every_status_when_opened', async () => {
    // Arrange & Act
    const panel = await openPurchase();
    // Assert
    const statuses = await within(panel).findAllByText(/^(Na fatura|Prevista)$/);
    expect(statuses.map((status) => status.querySelector('svg') !== null)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('should_highlight_only_the_current_installment_when_opened', async () => {
    // Arrange & Act
    const panel = await openPurchase();
    // Assert
    const rows = await within(panel).findAllByRole('listitem');
    expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual(['step', null, null]);
  });

  it('should_open_the_transaction_when_a_received_installment_is_chosen', async () => {
    // Arrange
    const panel = await openPurchase();
    // Act
    await userEvent.click(await within(panel).findByRole('button', { name: /Parcela 1/ }));
    // Assert
    const transactionPanel = await screen.findByRole('dialog', { name: 'Detalhes da transação' });
    expect(await within(transactionPanel).findByText('− R$ 130,68')).toBeVisible();
  });

  it('should_offer_retry_when_the_transaction_of_the_installment_fails', async () => {
    // Arrange
    const panel = await openPurchase({ [TRANSACTION_ROUTE]: failure });
    // Act
    await userEvent.click(await within(panel).findByRole('button', { name: /Parcela 1/ }));
    // Assert
    expect(await screen.findByText('Não foi possível carregar esta transação.')).toBeVisible();
  });

  it('should_go_back_to_the_list_when_the_panel_closes_after_following_an_installment', async () => {
    // Arrange
    const panel = await openPurchase();
    await userEvent.click(await within(panel).findByRole('button', { name: /Parcela 1/ }));
    await screen.findByRole('dialog', { name: 'Detalhes da transação' });
    // Act
    await userEvent.keyboard('{Escape}');
    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should_show_the_skeleton_when_the_purchase_is_loading', async () => {
    // Arrange & Act
    const panel = await openPurchase({
      [DETAIL_ROUTE]: () => new Promise<Response>(() => undefined),
    });
    // Assert
    expect(within(panel).getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
  });

  it('should_offer_retry_inside_the_panel_when_the_api_fails', async () => {
    // Arrange & Act
    const panel = await openPurchase({ [DETAIL_ROUTE]: failure });
    // Assert
    expect(await within(panel).findByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  });

  it('should_say_the_purchase_was_not_found_when_the_api_answers_404', async () => {
    // Arrange & Act
    const panel = await openPurchase({ [DETAIL_ROUTE]: () => errorResponse(404, 'NOT_FOUND') });
    // Assert
    expect(await within(panel).findByText('Compra não encontrada')).toBeVisible();
  });
});
