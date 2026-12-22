import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stubViewport } from '../../../test/helpers/match-media';
import {
  CARD_BILL,
  CATEGORIES,
  DEFAULT_PAGE,
  fixture,
  listQueries,
  pageResponse,
  PHARMACY,
  renderPage,
  SALARY_ENTRY,
  stubApi,
  TRANSPORT,
  YESTERDAY_PURCHASE,
} from './test-support';

function rowOf(description: string): HTMLElement {
  const row = screen.getByText(description).closest('button');
  if (!row) throw new Error(`Teste: ${description} não está dentro de um botão`);
  return row;
}

function daySection(headingName: string): HTMLElement {
  const section = screen.getByRole('heading', { name: headingName }).closest('section');
  if (!section) throw new Error('Teste: o cabeçalho do dia não está dentro de uma section');
  return section;
}

beforeEach(() => {
  // Só a data é falsa: os timers reais seguem rodando para o React Query e a espera da busca.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-04T15:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lista de transações', () => {
  it('should_group_by_day_with_today_and_yesterday_headers_when_the_list_loads', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    // Assert
    expect(await screen.findAllByRole('heading', { level: 2, name: /Hoje|Ontem/ })).toHaveLength(2);
  });

  it('should_show_the_day_total_without_transfers_when_the_day_has_a_card_payment', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    // Assert: 5.000,00 de salário − 89,90 da farmácia; os R$ 1.500,00 da fatura ficam de fora.
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    expect(within(daySection('Hoje')).getByText(/Total do dia/).parentElement).toHaveTextContent(
      '+ R$ 4.910,10',
    );
  });

  it('should_show_the_transfer_count_instead_of_the_total_when_filtering_transfers', async () => {
    // Arrange
    const SECOND_BILL = fixture(5, {
      description: 'PAGAMENTO FATURA 2',
      amountCents: -50000,
      category: CARD_BILL.category,
      categorySource: 'pluggy',
    });
    stubApi({ 'GET /api/v1/transactions': () => pageResponse([CARD_BILL, SECOND_BILL]) });
    // Act
    renderPage('/transacoes?type=transfer');
    // Assert
    await screen.findByText('PAGAMENTO FATURA 2');
    expect(within(daySection('Hoje')).getByText(/Total do dia/).parentElement).toHaveTextContent(
      '2 transferências',
    );
  });

  it('should_show_income_in_positive_expense_in_normal_text_and_transfer_muted_when_listing', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    // Assert
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    const classOf = (description: string, amount: string) =>
      within(rowOf(description)).getByText(amount).parentElement?.className ?? '';
    expect({
      income: classOf('SALÁRIO ACME', '+ R$ 5.000,00'),
      expense: classOf('FARMÁCIA SÃO JOÃO', '− R$ 89,90'),
      transfer: classOf('PAGAMENTO FATURA', '− R$ 1.500,00'),
    }).toEqual({
      income: expect.stringContaining('text-positive'),
      expense: expect.stringContaining('text-foreground'),
      transfer: expect.stringContaining('text-muted-foreground'),
    });
  });

  it('should_show_the_income_in_the_normal_color_when_values_are_hidden', async () => {
    // Arrange
    window.localStorage.setItem('valora.hide-values', 'true');
    stubApi();
    // Act
    renderPage();
    // Assert
    await screen.findByText('SALÁRIO ACME');
    const amount = within(rowOf('SALÁRIO ACME')).getByText('R$ ••••').parentElement;
    expect(amount).not.toHaveClass('text-positive');
  });

  it('should_show_the_installment_badge_and_uncategorized_label_when_the_transaction_has_them', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    // Assert
    await screen.findByText('TV 3/10');
    const row = rowOf('TV 3/10');
    expect({
      installment: within(row).getByText('3/10').textContent,
      category: within(row).getByText('Sem categoria').textContent,
    }).toEqual({ installment: 'Parcela 3/10', category: 'Sem categoria' });
  });

  it('should_replace_every_amount_with_hidden_text_when_values_are_hidden', async () => {
    // Arrange
    window.localStorage.setItem('valora.hide-values', 'true');
    stubApi();
    // Act
    renderPage();
    // Assert
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    expect(screen.queryByText(/\d,\d\d/)).not.toBeInTheDocument();
  });

  it('should_ask_for_the_current_month_when_no_filter_is_in_the_url', async () => {
    // Arrange
    const fetchMock = stubApi();
    // Act
    renderPage();
    // Assert
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    expect(listQueries(fetchMock)[0]?.toString()).toBe(
      'page=1&limit=50&from=2026-11-01&to=2026-11-30',
    );
  });

  it('should_show_the_end_of_period_line_when_all_transactions_are_loaded', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    // Assert
    expect(await screen.findByText('Não há mais transações neste período.')).toBeInTheDocument();
  });

  it('should_load_the_next_page_when_load_more_is_clicked', async () => {
    // Arrange
    const secondPageItem = fixture(9, { description: 'COMPRA DA SEGUNDA PÁGINA' });
    const fetchMock = stubApi({
      'GET /api/v1/transactions': (url) =>
        url.searchParams.get('page') === '2'
          ? pageResponse([secondPageItem], 2, 51)
          : pageResponse(DEFAULT_PAGE, 1, 51),
    });
    renderPage();
    // Act
    await userEvent.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    // Assert
    expect({
      isShown: await screen.findByText('COMPRA DA SEGUNDA PÁGINA'),
      pages: listQueries(fetchMock).map((query) => query.get('page')),
    }).toEqual({ isShown: expect.anything(), pages: ['1', '2'] });
  });
});

describe('estados', () => {
  it('should_show_the_skeleton_while_the_list_is_loading', () => {
    // Arrange
    stubApi({ 'GET /api/v1/transactions': () => new Promise<Response>(() => undefined) });
    // Act
    renderPage();
    // Assert
    expect(document.querySelector('[aria-hidden="true"] [data-slot="skeleton"]')).not.toBeNull();
  });

  it('should_show_the_period_empty_state_with_change_period_action_when_the_month_has_no_transactions', async () => {
    // Arrange
    stubApi({ 'GET /api/v1/transactions': () => pageResponse([]) });
    // Act
    renderPage();
    // Assert
    expect(await screen.findByText('Nenhuma transação neste período')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mudar período' })).toBeInTheDocument();
  });

  it('should_show_the_search_empty_state_and_clear_filters_when_nothing_matches', async () => {
    // Arrange
    stubApi({
      'GET /api/v1/transactions': (url) =>
        url.searchParams.get('search') ? pageResponse([]) : pageResponse(DEFAULT_PAGE),
    });
    renderPage('/transacoes?search=zzz');
    await screen.findByText('Nenhuma transação encontrada');
    // Act
    const [clearButton] = screen.getAllByRole('button', { name: 'Limpar filtros' });
    if (!clearButton) throw new Error('Teste: botão Limpar filtros não apareceu');
    await userEvent.click(clearButton);
    // Assert
    expect(await screen.findByText('FARMÁCIA SÃO JOÃO')).toBeInTheDocument();
  });

  it('should_show_the_error_state_and_retry_when_the_api_fails', async () => {
    // Arrange
    let shouldFail = true;
    stubApi({
      'GET /api/v1/transactions': () =>
        shouldFail
          ? Response.json(
              { error: { code: 'INTERNAL_ERROR', message: 'x', details: [] } },
              { status: 500 },
            )
          : pageResponse(DEFAULT_PAGE),
    });
    renderPage();
    await screen.findByRole('alert');
    shouldFail = false;
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    // Assert
    expect(await screen.findByText('FARMÁCIA SÃO JOÃO')).toBeInTheDocument();
  });
});

describe('filtros', () => {
  it('should_show_removable_chips_for_the_active_filters_in_the_url', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage(`/transacoes?category=${TRANSPORT.id}&type=expense`);
    // Assert
    await screen.findByRole('button', { name: 'Remover filtro Categoria: Transporte' });
    const chips = screen.getByRole('list', { name: 'Filtros ativos' });
    expect(
      within(chips)
        .getAllByRole('button', { name: /Remover filtro/ })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Remover filtro Categoria: Transporte', 'Remover filtro Tipo: Despesas']);
  });

  it('should_remove_the_category_filter_and_reload_when_its_chip_is_removed', async () => {
    // Arrange
    const fetchMock = stubApi();
    renderPage(`/transacoes?category=${TRANSPORT.id}`);
    // Act
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remover filtro Categoria: Transporte' }),
    );
    // Assert
    await waitFor(() => {
      expect(listQueries(fetchMock).map((query) => query.get('categoryId'))).toEqual([
        TRANSPORT.id,
        null,
      ]);
    });
  });

  it('should_search_only_after_300ms_without_typing_when_the_user_types', async () => {
    // Arrange
    const fetchMock = stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.type(screen.getByLabelText('Buscar'), 'farmacia');
    // Assert
    await waitFor(() => {
      expect(
        listQueries(fetchMock)
          .map((query) => query.get('search'))
          .filter((search) => search !== null),
      ).toEqual(['farmacia']);
    });
  });

  it('should_open_the_filters_panel_with_period_and_the_four_filters_when_on_a_phone', async () => {
    // Arrange
    stubViewport({ viewportWidth: 390 });
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    // Assert
    const panel = await screen.findByRole('dialog', { name: 'Filtros' });
    expect(
      ['Período', 'Categoria', 'Tipo', 'Origem', 'Conta'].map(
        (label) => within(panel).queryByLabelText(label) !== null,
      ),
    ).toEqual([true, true, true, true, true]);
  });

  it('should_focus_the_panel_and_not_a_field_when_the_filters_open_on_a_phone', async () => {
    // Arrange
    stubViewport({ viewportWidth: 390 });
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    // Assert
    const panel = await screen.findByRole('dialog', { name: 'Filtros' });
    // No iOS, um select que recebe o foco abre o seletor nativo sozinho.
    expect(panel).toHaveFocus();
  });

  it('should_show_no_description_when_the_filters_open_on_a_phone', async () => {
    // Arrange
    stubViewport({ viewportWidth: 390 });
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    // Assert
    const panel = await screen.findByRole('dialog', { name: 'Filtros' });
    expect(panel).not.toHaveAccessibleDescription();
  });

  it('should_show_only_search_period_and_filters_button_when_on_a_desktop', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Assert
    expect({
      search: screen.queryByLabelText('Buscar') !== null,
      period: screen.queryByLabelText('Período') !== null,
      filtersButton: screen.queryByRole('button', { name: 'Filtros' }) !== null,
      hiddenFields: ['Categoria', 'Tipo', 'Origem', 'Conta'].filter(
        (label) => screen.queryByLabelText(label) !== null,
      ),
    }).toEqual({ search: true, period: true, filtersButton: true, hiddenFields: [] });
  });

  it('should_open_a_popover_with_the_four_filters_when_the_filters_button_is_clicked_on_a_desktop', async () => {
    // Arrange
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    // Assert
    const popover = await screen.findByRole('dialog', { name: 'Filtros' });
    expect(
      ['Categoria', 'Tipo', 'Origem', 'Conta'].map(
        (label) => within(popover).queryByLabelText(label) !== null,
      ),
    ).toEqual([true, true, true, true]);
  });

  it('should_filter_and_count_active_filters_when_category_and_type_are_chosen', async () => {
    // Arrange
    const fetchMock = stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    const popover = await screen.findByRole('dialog', { name: 'Filtros' });
    // Act
    await userEvent.selectOptions(within(popover).getByLabelText('Categoria'), TRANSPORT.id);
    await userEvent.selectOptions(within(popover).getByLabelText('Tipo'), 'expense');
    // Assert
    expect(await screen.findByRole('button', { name: 'Filtros (2)' })).toBeInTheDocument();
    expect(listQueries(fetchMock).at(-1)?.get('categoryId')).toBe(TRANSPORT.id);
    expect(listQueries(fetchMock).at(-1)?.get('type')).toBe('expense');
  });

  it('should_show_labeled_chips_without_a_period_chip_and_not_count_the_period_on_a_desktop', async () => {
    // Arrange
    stubApi();
    // Act
    renderPage(`/transacoes?period=last-month&category=${TRANSPORT.id}&type=expense`);
    // Assert
    await screen.findByRole('button', { name: 'Remover filtro Categoria: Transporte' });
    const chips = screen.getByRole('list', { name: 'Filtros ativos' });
    expect({
      chips: within(chips)
        .getAllByRole('button', { name: /Remover filtro/ })
        .map((button) => button.getAttribute('aria-label')),
      filtersButton: screen.queryByRole('button', { name: 'Filtros (2)' }) !== null,
    }).toEqual({
      chips: ['Remover filtro Categoria: Transporte', 'Remover filtro Tipo: Despesas'],
      filtersButton: true,
    });
  });

  it('should_count_the_period_in_the_filters_button_when_on_a_phone', async () => {
    // Arrange
    stubViewport({ viewportWidth: 390 });
    stubApi();
    // Act
    renderPage(`/transacoes?period=last-month&category=${TRANSPORT.id}`);
    // Assert
    expect(await screen.findByRole('button', { name: /Filtros \(2\)/ })).toBeInTheDocument();
  });

  it('should_say_how_many_transactions_the_filter_brings_in_the_phone_panel', async () => {
    // Arrange
    stubViewport({ viewportWidth: 390 });
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    // Act
    await userEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    // Assert
    const panel = await screen.findByRole('dialog', { name: 'Filtros' });
    expect(within(panel).getByRole('button', { name: 'Ver 4 transações' })).toBeInTheDocument();
  });

  it('should_clear_the_panel_filters_and_keep_the_period_when_clear_is_clicked_in_the_popover', async () => {
    // Arrange
    const fetchMock = stubApi();
    renderPage(`/transacoes?period=last-month&category=${TRANSPORT.id}&type=expense`);
    await userEvent.click(await screen.findByRole('button', { name: 'Filtros (2)' }));
    const popover = await screen.findByRole('dialog', { name: 'Filtros' });
    // Act
    await userEvent.click(within(popover).getByRole('button', { name: 'Limpar filtros' }));
    // Assert
    await waitFor(() => {
      const lastQuery = listQueries(fetchMock).at(-1);
      expect({
        from: lastQuery?.get('from'),
        categoryId: lastQuery?.get('categoryId'),
        type: lastQuery?.get('type'),
      }).toEqual({ from: '2026-10-01', categoryId: null, type: null });
    });
  });

  it('should_return_the_focus_to_the_filters_button_when_the_popover_is_closed_with_escape', async () => {
    // Arrange
    stubApi();
    renderPage();
    await screen.findByText('FARMÁCIA SÃO JOÃO');
    const filtersButton = screen.getByRole('button', { name: 'Filtros' });
    await userEvent.click(filtersButton);
    await screen.findByRole('dialog', { name: 'Filtros' });
    // Act
    await userEvent.keyboard('{Escape}');
    // Assert
    await waitFor(() => expect(filtersButton).toHaveFocus());
  });

  it('should_clear_every_filter_and_the_count_when_clear_filters_is_clicked_in_the_chips', async () => {
    // Arrange
    stubApi();
    renderPage(`/transacoes?category=${TRANSPORT.id}&type=expense`);
    const chips = await screen.findByRole('list', { name: 'Filtros ativos' });
    // Act
    await userEvent.click(within(chips).getByRole('button', { name: 'Limpar filtros' }));
    // Assert
    expect(await screen.findByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Filtros ativos' })).not.toBeInTheDocument();
  });
});

describe('detalhe e troca de categoria', () => {
  async function openPharmacyDetail() {
    await userEvent.click(await screen.findByText('FARMÁCIA SÃO JOÃO'));
    return screen.findByRole('dialog', { name: 'Detalhes da transação' });
  }

  it('should_send_the_new_category_with_apply_always_and_close_the_detail_when_confirmed', async () => {
    // Arrange
    const patched: unknown[] = [];
    // O servidor de mentira lembra da troca, como o de verdade: o recarregamento a devolve.
    let pharmacy: Record<string, unknown> = PHARMACY;
    stubApi({
      'GET /api/v1/transactions': () =>
        pageResponse([pharmacy, SALARY_ENTRY, CARD_BILL, YESTERDAY_PURCHASE]),
      'PATCH /api/v1/transactions/00000000-0000-4000-8000-000000000001': (_url, init) => {
        patched.push(JSON.parse(String(init.body)));
        pharmacy = {
          ...PHARMACY,
          category: { id: TRANSPORT.id, name: 'Transporte', icon: 'car', kind: 'expense' },
          categorySource: 'user',
        };
        return Response.json({ ...pharmacy, ruleSuggestion: null });
      },
    });
    renderPage();
    const detail = await openPharmacyDetail();
    // Act
    await userEvent.click(
      within(detail).getByRole('checkbox', { name: /Aplicar sempre para “FARMÁCIA SÃO JOÃO”/ }),
    );
    await userEvent.click(within(detail).getByRole('button', { name: /Transporte/ }));
    // Assert
    expect(await screen.findByText(/Categoria trocada para Transporte/)).toBeInTheDocument();
    expect({
      body: patched,
      isDetailOpen: screen.queryByRole('dialog') !== null,
      listCategory: within(rowOf('FARMÁCIA SÃO JOÃO')).queryByText('Transporte') !== null,
    }).toEqual({
      body: [{ categoryId: TRANSPORT.id, applyAlways: true }],
      isDetailOpen: false,
      listCategory: true,
    });
  });

  it('should_keep_the_previous_category_and_warn_when_the_api_fails', async () => {
    // Arrange
    stubApi({
      'PATCH /api/v1/transactions/00000000-0000-4000-8000-000000000001': () =>
        Response.json(
          { error: { code: 'INTERNAL_ERROR', message: 'x', details: [] } },
          { status: 500 },
        ),
    });
    renderPage();
    const detail = await openPharmacyDetail();
    // Act
    await userEvent.click(within(detail).getByRole('button', { name: /Transporte/ }));
    // Assert
    expect(await screen.findByText(/A anterior foi mantida/)).toBeInTheDocument();
    expect(within(rowOf('FARMÁCIA SÃO JOÃO')).getByText('Mercado')).toBeInTheDocument();
  });

  it('should_offer_only_active_categories_matching_the_search_when_picking', async () => {
    // Arrange
    stubApi({
      'GET /api/v1/categories': () =>
        Response.json({
          items: [
            ...CATEGORIES,
            { ...TRANSPORT, id: crypto.randomUUID(), name: 'Táxi antigo', isArchived: true },
          ],
        }),
    });
    renderPage();
    const detail = await openPharmacyDetail();
    // Act
    await userEvent.type(within(detail).getByLabelText('Buscar categoria'), 'tra');
    // Assert
    expect(
      within(detail)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toContain('Transporte');
    expect(within(detail).queryByText('Táxi antigo')).not.toBeInTheDocument();
  });
});

describe('modo Selecionar na lista', () => {
  function bulkBodies(fetchMock: ReturnType<typeof stubApi>) {
    return fetchMock.mock.calls
      .filter(([input, init]) => {
        const url = new URL(String(input), 'http://localhost');
        return init?.method === 'PATCH' && url.pathname === '/api/v1/transactions/category';
      })
      .map(([, init]) => JSON.parse(String(init?.body)));
  }

  async function startSelecting() {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Selecionar' }));
  }

  it('should_change_the_category_of_the_selected_transactions_at_once', async () => {
    // Arrange
    const fetchMock = stubApi({
      'PATCH /api/v1/transactions/category': () =>
        Response.json({ updatedCount: 2, ruleSuggestion: null }),
    });
    await startSelecting();
    await userEvent.click(screen.getByRole('checkbox', { name: /FARMÁCIA SÃO JOÃO/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /TV 3\/10/ }));
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Trocar categoria' }));
    const panel = await screen.findByRole('dialog', { name: 'Trocar categoria de 2 transações' });
    await userEvent.click(within(panel).getByRole('button', { name: /Transporte/ }));
    // Assert
    expect(bulkBodies(fetchMock)).toEqual([
      { transactionIds: [PHARMACY.id, YESTERDAY_PURCHASE.id], categoryId: TRANSPORT.id },
    ]);
  });

  it('should_leave_the_selection_mode_and_confirm_when_the_bulk_change_succeeds', async () => {
    // Arrange
    stubApi({
      'PATCH /api/v1/transactions/category': () =>
        Response.json({ updatedCount: 1, ruleSuggestion: null }),
    });
    await startSelecting();
    await userEvent.click(screen.getByRole('checkbox', { name: /FARMÁCIA SÃO JOÃO/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Trocar categoria' }));
    const panel = await screen.findByRole('dialog', { name: 'Trocar categoria de 1 transação' });
    // Act
    await userEvent.click(within(panel).getByRole('button', { name: /Transporte/ }));
    // Assert
    await screen.findByText('1 transação trocada para Transporte.');
    expect(screen.queryByRole('region', { name: 'Ações da seleção' })).toBeNull();
  });

  it('should_select_the_range_when_shift_clicking_a_later_row', async () => {
    // Arrange
    stubApi();
    await startSelecting();
    await userEvent.click(screen.getByRole('checkbox', { name: /FARMÁCIA SÃO JOÃO/ }));
    // Act
    const user = userEvent.setup();
    await user.keyboard('{Shift>}');
    await user.click(screen.getByRole('checkbox', { name: /PAGAMENTO FATURA/ }));
    await user.keyboard('{/Shift}');
    // Assert
    const bar = screen.getByRole('region', { name: 'Ações da seleção' });
    expect(within(bar).getByText('3 selecionadas')).toBeVisible();
  });

  it('should_hide_the_apply_always_option_when_changing_in_bulk', async () => {
    // Arrange
    stubApi();
    await startSelecting();
    await userEvent.click(screen.getByRole('checkbox', { name: /FARMÁCIA SÃO JOÃO/ }));
    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Trocar categoria' }));
    // Assert
    const panel = await screen.findByRole('dialog', { name: 'Trocar categoria de 1 transação' });
    expect(within(panel).queryByRole('checkbox', { name: /Aplicar sempre/ })).toBeNull();
  });
});
