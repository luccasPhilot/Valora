import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getInstallmentPurchase,
  getInstallmentSummary,
  listInstallmentPurchases,
} from './installment-purchases';

const PURCHASE_ID = '00000000-0000-4000-8000-000000000001';
const CARD_ID = '00000000-0000-4000-8000-000000000003';
const CARD = { id: CARD_ID, name: 'GOLD', lastDigits: '1967', brandId: 'inter' };

const PURCHASE = {
  id: PURCHASE_ID,
  description: 'LOJA X',
  card: CARD,
  merchantBrandId: null,
  category: null,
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
};
const PURCHASE_PAGE = { items: [PURCHASE], pagination: { page: 1, limit: 30, total: 1 } };
const DETAIL = {
  ...PURCHASE,
  installments: [
    {
      number: 1,
      amountCents: 13068,
      status: 'before_history',
      isPaid: true,
      billMonth: null,
      isEstimated: false,
      date: null,
      transactionId: null,
    },
  ],
};
const SUMMARY = {
  months: [{ month: '2027-01-01', totalCents: 13068 }],
  remainingCents: 39204,
  activeCount: 1,
  lastMonth: '2027-03-01',
  cards: [{ ...CARD, remainingCents: 39204, creditLimitCents: null, limitPercent: null }],
};

function stubFetch(body: unknown) {
  const fetchMock = vi.fn((_input: string) => Promise.resolve(Response.json(body)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('listInstallmentPurchases', () => {
  it('should_ask_for_the_status_the_page_and_the_card_when_a_card_is_chosen', async () => {
    // Arrange
    const fetchMock = stubFetch(PURCHASE_PAGE);
    // Act
    await listInstallmentPurchases({ status: 'finished', accountId: CARD_ID }, 2);
    // Assert
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/v1/installment-purchases?status=finished&page=2&limit=30&accountId=${CARD_ID}`,
    );
  });

  it('should_return_the_page_when_the_response_is_valid', async () => {
    // Arrange
    stubFetch(PURCHASE_PAGE);
    // Act
    const page = await listInstallmentPurchases({ status: 'active', accountId: null }, 1);
    // Assert
    expect(page).toEqual(PURCHASE_PAGE);
  });

  it('should_fail_when_a_purchase_is_out_of_format', async () => {
    // Arrange
    stubFetch({ ...PURCHASE_PAGE, items: [{ ...PURCHASE, totalCents: 392.04 }] });
    // Act
    const request = listInstallmentPurchases({ status: 'active', accountId: null }, 1);
    // Assert
    await expect(request).rejects.toThrow();
  });
});

describe('getInstallmentPurchase', () => {
  it('should_accept_an_installment_without_month_when_it_is_older_than_the_history', async () => {
    // Arrange
    stubFetch(DETAIL);
    // Act
    const purchase = await getInstallmentPurchase(PURCHASE_ID);
    // Assert
    expect(purchase).toEqual(DETAIL);
  });

  it('should_fail_when_the_installments_are_missing', async () => {
    // Arrange
    stubFetch(PURCHASE);
    // Act
    const request = getInstallmentPurchase(PURCHASE_ID);
    // Assert
    await expect(request).rejects.toThrow();
  });
});

describe('getInstallmentSummary', () => {
  it('should_return_the_summary_when_the_bank_does_not_inform_the_limit', async () => {
    // Arrange
    stubFetch(SUMMARY);
    // Act
    const summary = await getInstallmentSummary(null);
    // Assert
    expect(summary).toEqual(SUMMARY);
  });

  it('should_fail_when_a_month_is_not_a_date', async () => {
    // Arrange
    stubFetch({ ...SUMMARY, months: [{ month: 'janeiro', totalCents: 1 }] });
    // Act
    const request = getInstallmentSummary(null);
    // Assert
    await expect(request).rejects.toThrow();
  });
});
