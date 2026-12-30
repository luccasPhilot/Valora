import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InvestmentItem } from '@/lib/api/investments';

import { group, overviewOf, position } from '../../../test/helpers/investments';
import type { stubRoutes } from '../../../test/helpers/stub-routes';
import { findOnlyRow, INVESTMENTS_ROUTE, renderInvestments, TODAY } from './test-support';

const INCO = position({
  name: 'Oferta INCO',
  subtype: null,
  balanceCents: 2500000,
  percent: 4.2,
  institutionName: 'INCO',
  source: 'manual',
  balanceUpdatedOn: '2026-12-20',
});
const WITH_APPLIED: InvestmentItem = {
  ...INCO,
  appliedCents: 2400000,
  gain: { cents: 100000, percent: 4.2 },
};
const CDI_110: InvestmentItem = {
  ...INCO,
  contractedRate: { indexer: 'CDI', indexerPercent: 110, fixedAnnualPercent: null },
  annualRatePercent: 15.11,
};
const UPDATE_ROUTE = `PATCH /api/v1/investments/${INCO.id}`;

/** A tela com `before`; depois de salvar, a API passa a devolver `after`, já com as contas dela. */
function renderSaving(before: InvestmentItem, after: InvestmentItem = before) {
  let stored = before;
  return renderInvestments({
    [INVESTMENTS_ROUTE]: () => Response.json(overviewOf([group('MUTUAL_FUND', [stored])])),
    [UPDATE_ROUTE]: () => {
      stored = after;
      return Response.json({ ...after, type: 'MUTUAL_FUND' });
    },
  });
}

async function openEdit(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: 'Editar Oferta INCO' }));
  return screen.findByRole('dialog', { name: 'Oferta INCO' });
}

/** Salva e espera o painel fechar; devolve a linha da posição, já com o que a API respondeu. */
async function saveAndReadRow(panel: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(within(panel).getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  return findOnlyRow('Fundos');
}

function sentBody(fetchMock: ReturnType<typeof stubRoutes>, method: string): unknown {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('cadastro com rendimento', () => {
  const CREATE_ROUTE = 'POST /api/v1/investments';

  /** A tela com um CDB; a posição criada entra na próxima consulta. */
  async function openCreate(created: InvestmentItem) {
    const cdbs = group('FIXED_INCOME', [
      position({ id: '00000000-0000-4000-8000-000000000009', name: 'CDB' }),
    ]);
    let groups = [cdbs];
    const fetchMock = renderInvestments({
      [INVESTMENTS_ROUTE]: () => Response.json(overviewOf(groups)),
      [CREATE_ROUTE]: () => {
        groups = [group('MUTUAL_FUND', [created]), cdbs];
        return Response.json({ ...created, type: 'MUTUAL_FUND' }, { status: 201 });
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar investimento' }));
    const panel = await screen.findByRole('dialog', { name: 'Novo investimento' });
    await userEvent.type(within(panel).getByLabelText('Valor atual'), '2500000');
    await userEvent.type(within(panel).getByLabelText('Nome'), 'Oferta INCO');
    await userEvent.type(within(panel).getByLabelText('Instituição'), 'INCO');
    await userEvent.click(within(panel).getByRole('radio', { name: 'Fundos' }));
    return { fetchMock, panel };
  }

  it('should_save_a_position_without_returns_when_the_optional_fields_stay_blank', async () => {
    // Arrange
    const { fetchMock, panel } = await openCreate(INCO);
    // Act
    await userEvent.click(within(panel).getByRole('button', { name: 'Adicionar investimento' }));
    // Assert
    const row = await findOnlyRow('Fundos');
    expect(row.textContent).toBe('Oferta INCOManualINCOAtualizado em 20/12/2026 R$ 25.000,00');
    expect(sentBody(fetchMock, 'POST')).toMatchObject({
      appliedCents: null,
      contractedRate: null,
      dueDate: null,
    });
  });

  it('should_send_the_applied_value_the_rate_and_the_due_date_when_they_are_filled', async () => {
    // Arrange
    const { fetchMock, panel } = await openCreate(WITH_APPLIED);
    // Act
    await userEvent.type(within(panel).getByLabelText('Valor aplicado'), '2400000');
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), 'IPCA +');
    await userEvent.type(within(panel).getByLabelText('Percentual da taxa'), '7,45');
    await userEvent.type(within(panel).getByLabelText('Vencimento'), '2028-03-15');
    await userEvent.click(within(panel).getByRole('button', { name: 'Adicionar investimento' }));
    // Assert
    await waitFor(() =>
      expect(sentBody(fetchMock, 'POST')).toMatchObject({
        appliedCents: 2400000,
        contractedRate: { indexer: 'IPCA', indexerPercent: 100, fixedAnnualPercent: 7.45 },
        dueDate: '2028-03-15',
      }),
    );
  });
});

describe('rendimento na edição', () => {
  it('should_show_how_much_it_returned_when_the_applied_value_is_saved', async () => {
    // Arrange
    const fetchMock = renderSaving(INCO, WITH_APPLIED);
    const panel = await openEdit();
    // Act
    await userEvent.type(within(panel).getByLabelText('Valor aplicado'), '2400000');
    const row = await saveAndReadRow(panel);
    // Assert
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ appliedCents: 2400000 });
    await waitFor(() => expect(row).toHaveTextContent('+ 4,2%'));
  });

  it('should_show_the_rate_and_the_yearly_rate_when_cdi_plus_is_saved', async () => {
    // Arrange
    const contractedRate = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };
    const fetchMock = renderSaving(INCO, { ...INCO, contractedRate, annualRatePercent: 19.33 });
    const panel = await openEdit();
    // Act
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), 'CDI +');
    await userEvent.type(within(panel).getByLabelText('Percentual da taxa'), '5');
    const row = await saveAndReadRow(panel);
    // Assert
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ contractedRate });
    await waitFor(() => expect(row).toHaveTextContent('CDI + 5% 19,33% a.a.'));
  });

  it('should_accept_the_comma_when_a_fixed_rate_is_typed', async () => {
    // Arrange
    const contractedRate = { indexer: null, indexerPercent: null, fixedAnnualPercent: 12.5 };
    const fetchMock = renderSaving(INCO, { ...INCO, contractedRate, annualRatePercent: 12.5 });
    const panel = await openEdit();
    // Act
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), 'Prefixada');
    await userEvent.type(within(panel).getByLabelText('Percentual da taxa'), '12,5');
    const row = await saveAndReadRow(panel);
    // Assert
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ contractedRate });
    await waitFor(() => expect(row).toHaveTextContent('12,5% a.a.'));
  });

  it.each([
    ['is_missing', '', 'Informe o percentual da taxa'],
    ['is_above_the_limit', '501', 'Use um percentual maior que zero e até 500'],
  ])('should_point_to_the_field_and_send_nothing_when_the_percent_%s', async (_, typed, error) => {
    // Arrange
    const fetchMock = renderSaving(INCO);
    const panel = await openEdit();
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), '% do CDI');
    const field = within(panel).getByLabelText('Percentual da taxa');
    if (typed) await userEvent.type(field, typed);
    // Act
    await userEvent.click(within(panel).getByRole('button', { name: 'Salvar' }));
    // Assert
    expect(await within(panel).findByText(error)).toBeVisible();
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(expect.stringContaining(error));
    expect(sentBody(fetchMock, 'PATCH')).toBeUndefined();
  });

  it('should_stop_showing_the_rate_when_sem_taxa_is_saved', async () => {
    // Arrange
    const fetchMock = renderSaving(CDI_110, INCO);
    const panel = await openEdit();
    // Act
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), 'Sem taxa');
    const row = await saveAndReadRow(panel);
    // Assert
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ contractedRate: null });
    await waitFor(() => expect(row).not.toHaveTextContent('do CDI'));
  });

  it('should_stop_showing_the_gain_when_the_applied_value_is_cleared', async () => {
    // Arrange
    const fetchMock = renderSaving(WITH_APPLIED, INCO);
    const panel = await openEdit();
    // Act
    await userEvent.clear(within(panel).getByLabelText('Valor aplicado'));
    const row = await saveAndReadRow(panel);
    // Assert
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ appliedCents: null });
    await waitFor(() => expect(row).not.toHaveTextContent('4,2%'));
  });

  it('should_keep_the_applied_value_without_showing_it_when_values_are_hidden', async () => {
    // Arrange
    const fetchMock = renderSaving({ ...WITH_APPLIED, contractedRate: CDI_110.contractedRate });
    await screen.findByRole('region', { name: 'Fundos' });
    await userEvent.click(screen.getByRole('button', { name: /ocultar valores/i }));
    // Act
    const panel = await openEdit();
    // Assert
    expect(within(panel).getByLabelText('Valor aplicado')).toHaveValue('');
    expect(panel).not.toHaveTextContent(/R\$ \d/);
    expect(within(panel).getByText(/\+4,2%/)).toBeVisible();
    expect(within(panel).getByLabelText('Percentual da taxa')).toHaveValue('110');
    await saveAndReadRow(panel);
    expect(sentBody(fetchMock, 'PATCH')).toBeUndefined();
  });

  it('should_show_the_share_and_the_saved_gain_when_the_edit_opens', async () => {
    // Arrange
    renderSaving({ ...WITH_APPLIED, percent: 24.6 });
    // Act
    const panel = await openEdit();
    // Assert
    expect(panel).toHaveAccessibleDescription('INCO · 24,6% da carteira');
    expect(panel).toHaveTextContent('+ R$ 1.000,00 (+4,2%)');
  });

  it('should_show_the_saved_loss_in_red_when_the_position_is_worth_less_than_applied', async () => {
    // Arrange
    renderSaving({ ...INCO, appliedCents: 2600000, gain: { cents: -100000, percent: -3.8 } });
    // Act
    const panel = await openEdit();
    // Assert
    expect(within(panel).getByText(/\(−3,8%\)/)).toHaveClass('text-destructive');
  });

  it('should_hide_the_saved_gain_when_the_applied_value_is_being_changed', async () => {
    // Arrange
    renderSaving(WITH_APPLIED);
    const panel = await openEdit();
    // Act
    await userEvent.clear(within(panel).getByLabelText('Valor aplicado'));
    // Assert
    expect(within(panel).queryByText('desde a aplicação')).toBeNull();
  });

  it('should_explain_what_to_type_when_the_optional_fields_are_shown', async () => {
    // Arrange
    renderSaving(INCO);
    const panel = await openEdit();
    // Act
    await userEvent.selectOptions(within(panel).getByLabelText('Taxa'), 'IPCA +');
    // Assert
    expect(within(panel).getByLabelText('Valor aplicado')).toHaveAccessibleDescription(
      /Deixe em branco se o investimento paga juros ou parcelas no caminho/,
    );
    expect(within(panel).getByLabelText('Taxa')).toHaveAccessibleDescription(
      'Taxa bruta do contrato, ao ano. Com IPCA +, a conta usa o IPCA dos últimos 12 meses.',
    );
  });
});
