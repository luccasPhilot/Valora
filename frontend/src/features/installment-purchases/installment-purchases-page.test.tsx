import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { requestedUrls } from '../../../test/helpers/stub-routes';
import {
  EMPTY_SUMMARY,
  failure,
  GOLD_ID,
  LIST_ROUTE,
  listRoute,
  purchase,
  purchasePage,
  purchases,
  renderPurchases,
  stubPurchases,
  summary,
  SUMMARY_ROUTE,
} from './test-support';

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

function findHero() {
  return screen.findByRole('region', { name: 'Falta pagar em parcelas' });
}

describe('InstallmentPurchasesPage overview', () => {
  it('should_show_what_is_left_to_pay_and_the_last_month_when_there_is_one_active_purchase', async () => {
    // Arrange
    stubPurchases();
    // Act
    renderPurchases();
    // Assert
    const hero = await findHero();
    expect(hero).toHaveTextContent('R$ 392,04');
    expect(hero).toHaveTextContent('em 1 compra · última parcela em março de 2027');
  });

  it('should_list_each_bill_month_when_there_are_installments_ahead', async () => {
    // Arrange
    stubPurchases();
    // Act
    renderPurchases();
    // Assert
    const months = await screen.findByRole('region', { name: 'Comprometido por mês' });
    expect(
      within(months)
        .getAllByRole('listitem')
        .map((month) => month.textContent),
    ).toEqual([
      'Fatura de jan. 2027R$ 130,68',
      'Fatura de fev. 2027R$ 130,68',
      'Fatura de mar. 2027R$ 130,68',
    ]);
  });

  it('should_explain_the_missing_months_when_only_past_bills_are_unpaid', async () => {
    // Arrange
    stubPurchases({ [SUMMARY_ROUTE]: () => Response.json(summary({ months: [] })) });
    // Act
    renderPurchases();
    // Assert
    const months = await screen.findByRole('region', { name: 'Comprometido por mês' });
    expect(months).toHaveTextContent('O que falta é de fatura que já venceu.');
  });

  it('should_show_the_share_of_the_limit_when_the_bank_informs_it', async () => {
    // Arrange
    stubPurchases();
    // Act
    renderPurchases();
    // Assert
    const limits = await screen.findByRole('region', { name: 'Limite ocupado por parcelas' });
    expect(within(limits).getByRole('listitem')).toHaveTextContent(
      'GOLD final 1967R$ 392,0410,2% do limite',
    );
  });

  it('should_show_only_the_amount_when_the_bank_does_not_inform_the_limit', async () => {
    // Arrange
    const [card] = summary().cards;
    const withoutLimit = { ...card, creditLimitCents: null, limitPercent: null };
    stubPurchases({ [SUMMARY_ROUTE]: () => Response.json(summary({ cards: [withoutLimit] })) });
    // Act
    renderPurchases();
    // Assert
    const limits = await screen.findByRole('region', { name: 'Limite ocupado por parcelas' });
    expect(limits).not.toHaveTextContent('do limite');
  });

  it('should_hide_the_amounts_and_keep_the_counts_when_hide_values_is_on', async () => {
    // Arrange
    stubPurchases();
    renderPurchases();
    const hero = await findHero();
    // Act
    await userEvent.click(screen.getByRole('button', { name: /ocultar valores/i }));
    // Assert
    const row = screen.getByRole('button', { name: /MC SURPREENDA/ });
    expect(hero).toHaveTextContent('R$ ••••');
    expect(row).toHaveTextContent('Pago R$ •••• · Falta R$ ••••');
    expect(row).toHaveTextContent('1 de 3');
  });
});

describe('InstallmentPurchasesPage active purchases', () => {
  it('should_describe_the_purchase_in_the_row_when_it_was_just_made', async () => {
    // Arrange
    stubPurchases();
    // Act
    renderPurchases();
    // Assert
    const row = await screen.findByRole('button', { name: /MC SURPREENDA/ });
    expect(row).toHaveTextContent('Parcela 1 de 3');
    expect(row).toHaveTextContent('GOLD final 1967 · comprada em 17/12/2026');
    expect(row).toHaveTextContent('Parcelas pagas: 0 de 3');
    expect(row).toHaveTextContent('Pago R$ 0,00 · Falta R$ 392,04');
    expect(row).toHaveTextContent('Última parcela na fatura de março de 2027');
  });

  it('should_show_the_first_five_and_offer_the_rest_when_there_are_seven', async () => {
    // Arrange
    stubPurchases({ [LIST_ROUTE]: listRoute({ active: () => purchasePage(purchases(7)) }) });
    renderPurchases();
    const list = await screen.findByRole('list', { name: 'Compras em andamento' });
    const collapsedCount = within(list).getAllByRole('listitem').length;
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar mais 2' }));
    // Assert
    expect([collapsedCount, within(list).getAllByRole('listitem').length]).toEqual([5, 7]);
  });

  it('should_load_the_next_page_when_there_are_more_purchases_than_one_page', async () => {
    // Arrange
    const everyPurchase = purchases(31);
    stubPurchases({
      [LIST_ROUTE]: listRoute({
        active: (url) =>
          url.searchParams.get('page') === '2'
            ? purchasePage(everyPurchase.slice(30), 31, 2)
            : purchasePage(everyPurchase.slice(0, 30), 31),
      }),
    });
    renderPurchases();
    await userEvent.click(await screen.findByRole('button', { name: 'Mostrar mais 26' }));
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    // Assert
    expect(await screen.findByRole('button', { name: /Compra 31/ })).toBeVisible();
  });
});

describe('InstallmentPurchasesPage finished purchases', () => {
  const finished = purchases(6, { status: 'finished', paidCount: 3, remainingCents: 0 });

  it('should_start_collapsed_with_the_count_when_there_are_finished_purchases', async () => {
    // Arrange
    stubPurchases({ [LIST_ROUTE]: listRoute({ finished: () => purchasePage(finished) }) });
    // Act
    renderPurchases();
    // Assert
    const toggle = await screen.findByRole('button', { name: 'Quitadas (6)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /Compra 1/ })).not.toBeInTheDocument();
  });

  it('should_list_them_when_the_section_is_opened', async () => {
    // Arrange
    stubPurchases({ [LIST_ROUTE]: listRoute({ finished: () => purchasePage(finished) }) });
    renderPurchases();
    // Act
    await userEvent.click(await screen.findByRole('button', { name: 'Quitadas (6)' }));
    // Assert
    expect(screen.getAllByRole('button', { name: /Compra \d/ })).toHaveLength(6);
  });

  it('should_load_the_next_page_when_there_are_more_finished_than_one_page', async () => {
    // Arrange
    const everyPurchase = purchases(31, { status: 'finished' });
    stubPurchases({
      [LIST_ROUTE]: listRoute({
        finished: (url) =>
          url.searchParams.get('page') === '2'
            ? purchasePage(everyPurchase.slice(30), 31, 2)
            : purchasePage(everyPurchase.slice(0, 30), 31),
      }),
    });
    renderPurchases();
    await userEvent.click(await screen.findByRole('button', { name: 'Quitadas (31)' }));
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    // Assert
    expect(await screen.findByRole('button', { name: /Compra 31/ })).toBeVisible();
  });
});

describe('InstallmentPurchasesPage card filter', () => {
  it('should_filter_the_summary_and_both_lists_when_a_card_is_chosen', async () => {
    // Arrange
    const fetchMock = stubPurchases();
    renderPurchases();
    await screen.findByRole('option', { name: 'GOLD final 1967' });
    // Act
    await userEvent.selectOptions(screen.getByLabelText('Cartão'), GOLD_ID);
    // Assert
    await waitFor(() =>
      expect(
        requestedUrls(fetchMock, '/api/v1/installment-purchases').filter((url) =>
          url.includes(`accountId=${GOLD_ID}`),
        ),
      ).toHaveLength(3),
    );
    expect(screen.getByLabelText('Busca do endereço')).toHaveTextContent(`?cartao=${GOLD_ID}`);
  });

  it('should_start_filtered_when_the_address_has_the_card', async () => {
    // Arrange
    const fetchMock = stubPurchases();
    // Act
    renderPurchases(`/parcelamentos?cartao=${GOLD_ID}`);
    // Assert
    await waitFor(() => expect(screen.getByLabelText('Cartão')).toHaveValue(GOLD_ID));
    expect(
      requestedUrls(fetchMock, '/api/v1/installment-purchases').every((url) =>
        url.includes(`accountId=${GOLD_ID}`),
      ),
    ).toBe(true);
  });

  it('should_show_all_cards_when_the_address_has_a_card_that_does_not_exist', async () => {
    // Arrange
    stubPurchases();
    // Act
    renderPurchases('/parcelamentos?cartao=nao-existe');
    // Assert
    await findHero();
    await waitFor(() => expect(screen.getByLabelText('Cartão')).toHaveValue(''));
  });

  it('should_keep_the_filter_on_screen_when_the_chosen_card_fails_to_load', async () => {
    // Arrange
    stubPurchases({
      [SUMMARY_ROUTE]: (url) =>
        url.searchParams.has('accountId') ? failure() : Response.json(summary()),
    });
    renderPurchases();
    await screen.findByRole('option', { name: 'GOLD final 1967' });
    // Act
    await userEvent.selectOptions(screen.getByLabelText('Cartão'), GOLD_ID);
    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    expect(screen.getByLabelText('Cartão')).toBeVisible();
  });
});

describe('InstallmentPurchasesPage states', () => {
  it('should_show_the_skeleton_when_the_data_is_loading', () => {
    // Arrange
    stubPurchases({ [SUMMARY_ROUTE]: () => new Promise<Response>(() => undefined) });
    // Act
    renderPurchases();
    // Assert
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
  });

  it('should_show_the_empty_state_and_keep_the_finished_when_nothing_is_active', async () => {
    // Arrange
    stubPurchases({
      [SUMMARY_ROUTE]: () => Response.json(EMPTY_SUMMARY),
      [LIST_ROUTE]: listRoute({
        finished: () => purchasePage([purchase({ status: 'finished' })]),
      }),
    });
    // Act
    renderPurchases();
    // Assert
    expect(await screen.findByText('Nenhuma compra parcelada em andamento')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Quitadas (1)' })).toBeVisible();
    expect(screen.queryByText('Falta pagar em parcelas')).not.toBeInTheDocument();
  });

  it('should_load_the_screen_when_the_user_retries_after_a_failure', async () => {
    // Arrange
    let isDown = true;
    stubPurchases({ [SUMMARY_ROUTE]: () => (isDown ? failure() : Response.json(summary())) });
    renderPurchases();
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    isDown = false;
    // Act
    await userEvent.click(retry);
    // Assert
    expect(await findHero()).toBeVisible();
  });

  it('should_show_the_error_state_when_the_response_is_out_of_format', async () => {
    // Arrange
    stubPurchases({ [LIST_ROUTE]: () => purchasePage([{ id: 1 }]) });
    // Act
    renderPurchases();
    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  });
});
