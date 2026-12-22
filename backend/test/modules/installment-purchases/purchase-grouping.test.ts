import { describe, expect, it } from 'vitest';

import { groupIntoPurchases } from '../../../src/modules/installment-purchases/purchase-grouping.js';
import { installment } from './installment-builder.js';

describe('groupIntoPurchases', () => {
  it('should_return_no_purchases_when_there_are_no_transactions', () => {
    // Arrange & Act
    const purchases = groupIntoPurchases([]);
    // Assert
    expect(purchases).toEqual([]);
  });

  it('should_join_the_installments_when_the_cents_differ_between_them', () => {
    // Arrange
    const purchase = { purchaseDate: '2026-09-01', descriptionNormalized: 'MP EAYZBASIC' };
    const transactions = [
      installment({ ...purchase, installmentNumber: 3, date: '2026-11-01', amountCents: -5998 }),
      installment({ ...purchase, installmentNumber: 1, date: '2026-09-01', amountCents: -6000 }),
      installment({ ...purchase, installmentNumber: 2, date: '2026-10-02', amountCents: -5998 }),
    ];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases.map(({ received }) => received.map(({ id }) => id))).toEqual([
      ['tx-1', 'tx-2', 'tx-3'],
    ]);
  });

  it('should_keep_two_purchases_when_equal_ones_were_made_on_different_days', () => {
    // Arrange
    const transactions = [
      installment({ id: 'a', date: '2026-05-02', purchaseDate: '2026-05-02' }),
      installment({ id: 'b', date: '2026-05-20', purchaseDate: '2026-05-20' }),
    ];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases.map(({ first }) => first.id)).toEqual(['a', 'b']);
  });

  it.each([
    ['card', { accountId: 'other-card' }],
    ['description', { descriptionNormalized: 'LOJA Y' }],
    ['installment_total', { installmentTotal: 4 }],
  ])('should_keep_two_purchases_when_the_%s_differs', (_field, difference) => {
    // Arrange
    const transactions = [installment(), installment({ id: 'other', ...difference })];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases).toHaveLength(2);
  });

  it('should_join_by_description_and_total_when_no_installment_has_the_purchase_date', () => {
    // Arrange
    const transactions = [
      installment({ installmentNumber: 1, date: '2026-10-17', purchaseDate: null }),
      installment({ installmentNumber: 2, date: '2026-11-17', purchaseDate: null }),
    ];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases).toHaveLength(1);
  });

  it('should_join_the_undated_installment_to_the_latest_purchase_before_it_when_two_match', () => {
    // Arrange
    const transactions = [
      installment({ id: 'may', date: '2026-05-02', purchaseDate: '2026-05-02' }),
      installment({ id: 'aug', date: '2026-08-02', purchaseDate: '2026-08-02' }),
      installment({ id: 'x', installmentNumber: 2, date: '2026-06-02', purchaseDate: null }),
    ];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases.map(({ transactionIds }) => transactionIds)).toEqual([['may', 'x'], ['aug']]);
  });

  it('should_join_the_undated_installment_to_the_only_purchase_when_it_is_older_than_it', () => {
    // Arrange
    const transactions = [
      installment({ date: '2026-12-16', purchaseDate: null }),
      installment({ installmentNumber: 2, date: '2027-01-17' }),
    ];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases).toHaveLength(1);
  });

  it.each([
    ['refund', { amountCents: 13068 }],
    ['zero_amount', { amountCents: 0 }],
    ['single_installment', { installmentTotal: 1 }],
    ['number_above_the_total', { installmentNumber: 4 }],
    ['number_zero', { installmentNumber: 0 }],
  ])('should_ignore_the_transaction_when_it_is_a_%s', (_case, overrides) => {
    // Arrange
    const transactions = [installment(overrides)];
    // Act
    const purchases = groupIntoPurchases(transactions);
    // Assert
    expect(purchases).toEqual([]);
  });

  it('should_keep_the_posted_one_when_the_same_number_is_also_pending', () => {
    // Arrange: a pendente é mais recente, mas a postada vence.
    const transactions = [
      installment({ id: 'posted' }),
      installment({ id: 'pending', isPending: true, date: '2026-12-18' }),
    ];
    // Act
    const [purchase] = groupIntoPurchases(transactions);
    // Assert
    expect(purchase?.received.map(({ id }) => id)).toEqual(['posted']);
  });

  it('should_keep_the_latest_one_when_the_same_number_came_twice_with_the_same_status', () => {
    // Arrange
    const transactions = [
      installment({ id: 'newer', date: '2026-12-18' }),
      installment({ id: 'older' }),
    ];
    // Act
    const [purchase] = groupIntoPurchases(transactions);
    // Assert
    expect(purchase?.received.map(({ id }) => id)).toEqual(['newer']);
  });

  it('should_remember_every_transaction_id_when_a_number_is_repeated', () => {
    // Arrange
    const transactions = [
      installment({ id: 'posted' }),
      installment({ id: 'pending', isPending: true }),
    ];
    // Act
    const [purchase] = groupIntoPurchases(transactions);
    // Assert
    expect(purchase?.transactionIds).toEqual(['posted', 'pending']);
  });
});
