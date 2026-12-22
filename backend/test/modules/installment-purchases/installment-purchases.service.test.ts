import { describe, expect, it, vi } from 'vitest';

import type {
  InstallmentPurchasesRepository,
  InstallmentRecord,
} from '../../../src/modules/installment-purchases/installment-purchases.repository.js';
import { InstallmentPurchasesService } from '../../../src/modules/installment-purchases/installment-purchases.service.js';
import { NotFoundError, ValidationError } from '../../../src/shared/errors.js';
import { CARD_ID, DECEMBER_BILL, installment } from './installment-builder.js';

const NOW = new Date('2026-12-21T15:00:00Z');

function record(overrides: Parameters<typeof installment>[0]): InstallmentRecord {
  return {
    ...installment(overrides),
    description: 'Loja X',
    merchantBrandId: null,
    category: null,
    card: { id: CARD_ID, name: 'GOLD', lastDigits: '1967', brandId: null, creditLimitCents: null },
  };
}

/** Compra de 2 parcelas; as datas dizem se as faturas dela já foram pagas. */
function purchase(name: string, firstDate: string, secondDate: string): InstallmentRecord[] {
  const shared = { descriptionNormalized: name, purchaseDate: firstDate, installmentTotal: 2 };
  return [
    record({ ...shared, id: `${name}-1`, installmentNumber: 1, date: firstDate }),
    record({ ...shared, id: `${name}-2`, installmentNumber: 2, date: secondDate }),
  ];
}

function buildService(installments: readonly InstallmentRecord[], { isCard = true } = {}) {
  const findInstallments = vi.fn().mockResolvedValue(installments);
  const repository: Pick<InstallmentPurchasesRepository, 'findInstallments' | 'isCreditCard'> = {
    findInstallments,
    isCreditCard: vi.fn().mockResolvedValue(isCard),
  };
  const novemberBill = {
    closingDate: '2026-11-11',
    dueDate: '2026-11-18',
    status: 'paid',
  } as const;
  const billDetails = { accountId: CARD_ID, totalCents: 100, paidCents: 100 };
  const bills = [novemberBill, DECEMBER_BILL].map((bill) => ({
    ...bill,
    ...billDetails,
    id: bill.dueDate,
  }));
  const service = new InstallmentPurchasesService({
    repository,
    bills: { billsWithStatus: vi.fn().mockResolvedValue(new Map([[CARD_ID, bills]])) },
    now: () => NOW,
  });
  return { service, findInstallments };
}

describe('InstallmentPurchasesService.list', () => {
  const ACTIVE = [
    ...purchase('older', '2026-11-20', '2026-12-20'),
    ...purchase('newer', '2026-12-15', '2027-01-15'),
  ];

  it('should_list_the_latest_purchase_first_when_they_are_active', async () => {
    // Arrange
    const { service } = buildService(ACTIVE);
    // Act
    const { items } = await service.list({ status: 'active', page: 1, limit: 30 });
    // Assert
    expect(items.map(({ id }) => id)).toEqual(['newer-1', 'older-1']);
  });

  it('should_list_the_latest_last_installment_first_when_they_are_finished', async () => {
    // Arrange: a comprada antes terminou depois.
    const { service } = buildService([
      ...purchase('ended-in-november', '2026-10-05', '2026-11-05'),
      ...purchase('ended-in-december', '2026-10-01', '2026-12-01'),
    ]);
    // Act
    const { items } = await service.list({ status: 'finished', page: 1, limit: 30 });
    // Assert
    expect(items.map(({ id }) => id)).toEqual(['ended-in-december-1', 'ended-in-november-1']);
  });

  it.each([
    [1, ['newer-1']],
    [2, ['older-1']],
    [3, []],
  ])('should_return_page_%s_with_the_whole_total', async (page, ids) => {
    // Arrange
    const { service } = buildService(ACTIVE);
    // Act
    const { items, total } = await service.list({ status: 'active', page, limit: 1 });
    // Assert
    expect({ ids: items.map(({ id }) => id), total }).toEqual({ ids, total: 2 });
  });

  it('should_reject_the_filter_when_the_account_is_not_a_card', async () => {
    // Arrange
    const { service } = buildService([], { isCard: false });
    // Act
    const call = service.list({ status: 'active', accountId: 'checking', page: 1, limit: 30 });
    // Assert
    await expect(call).rejects.toThrow(ValidationError);
  });
});

describe('InstallmentPurchasesService.get', () => {
  it('should_find_the_purchase_when_the_id_is_of_a_replaced_pending_installment', async () => {
    // Arrange
    const { service } = buildService([
      record({ id: 'posted' }),
      record({ id: 'pending', isPending: true }),
    ]);
    // Act
    const { id } = await service.get('pending');
    // Assert
    expect(id).toBe('posted');
  });

  it('should_fail_when_the_transaction_is_not_of_a_purchase', async () => {
    // Arrange
    const { service } = buildService([record({})]);
    // Act
    const call = service.get('other');
    // Assert
    await expect(call).rejects.toThrow(NotFoundError);
  });
});

describe('InstallmentPurchasesService.purchaseIdsOf', () => {
  it('should_ask_only_for_the_cards_with_installments_once_each', async () => {
    // Arrange
    const { service, findInstallments } = buildService([]);
    // Act
    await service.purchaseIdsOf([
      { id: 'a', installmentTotal: 3, account: { id: 'gold' } },
      { id: 'b', installmentTotal: 2, account: { id: 'gold' } },
      { id: 'c', installmentTotal: 1, account: { id: 'black' } },
      { id: 'd', installmentTotal: null, account: { id: 'checking' } },
    ]);
    // Assert
    expect(findInstallments.mock.calls).toEqual([[['gold']]]);
  });
});
