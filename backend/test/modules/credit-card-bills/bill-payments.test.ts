import { describe, expect, it } from 'vitest';

import {
  type AccountDebit,
  applyCardPayments,
  type CardPayment,
  findBillsPaidByDebit,
  oldestClosingDate,
  settleWithDebits,
  settleWithRefunds,
} from '../../../src/modules/credit-card-bills/bill-payments.js';
import type { StoredBill } from '../../../src/modules/credit-card-bills/bill-selection.js';

function bill(closingDate: string | null, overrides: Partial<StoredBill> = {}): StoredBill {
  return {
    id: `bill-${closingDate}`,
    dueDate: '2026-10-10',
    closingDate,
    totalCents: 100000,
    paidCents: 0,
    ...overrides,
  };
}

function payment(date: string, amountCents = 100000): CardPayment {
  return { date, amountCents };
}

function paidCentsOf(bills: readonly StoredBill[], payments: readonly CardPayment[]): number[] {
  return applyCardPayments(bills, payments).map((applied) => applied.paidCents);
}

describe('applyCardPayments', () => {
  it('should_use_the_statement_payment_when_the_bank_reports_none', () => {
    // Arrange
    const bills = [bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-10')]);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_not_add_both_when_the_bank_reports_the_same_payment_as_the_statement', () => {
    // Arrange
    const bills = [bill('2026-10-03', { paidCents: 100000 })];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-10')]);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_keep_the_reported_value_when_it_is_larger_than_the_statement', () => {
    // Arrange
    const bills = [bill('2026-10-03', { paidCents: 80000 })];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-10', 30000)]);
    // Assert
    expect(paid).toEqual([80000]);
  });

  it('should_add_the_payments_when_the_bill_was_paid_in_two_parts', () => {
    // Arrange
    const bills = [bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-05', 60000), payment('2026-10-09', 40000)]);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_report_a_partial_value_when_the_statement_covers_only_part_of_the_bill', () => {
    // Arrange
    const bills = [bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-09', 30000)]);
    // Assert
    expect(paid).toEqual([30000]);
  });

  it('should_ignore_a_payment_when_it_was_made_on_the_closing_date', () => {
    // Arrange
    const bills = [bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-03')]);
    // Assert
    expect(paid).toEqual([0]);
  });

  it('should_count_a_payment_when_it_was_made_the_day_after_closing', () => {
    // Arrange
    const bills = [bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-04')]);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_count_for_the_earlier_bill_when_paid_on_the_next_closing_date', () => {
    // Arrange
    const bills = [bill('2026-10-03'), bill('2026-11-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-11-03')]);
    // Assert
    expect(paid).toEqual([100000, 0]);
  });

  it('should_count_for_the_later_bill_when_paid_after_the_next_closing_date', () => {
    // Arrange
    const bills = [bill('2026-11-03'), bill('2026-10-03')];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-11-10')]);
    // Assert
    expect(paid).toEqual([100000, 0]);
  });

  it('should_keep_the_reported_value_when_the_bill_has_no_closing_date', () => {
    // Arrange
    const bills = [bill(null)];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-10-10')]);
    // Assert
    expect(paid).toEqual([0]);
  });

  it('should_extend_the_cycle_when_the_next_bill_has_no_closing_date', () => {
    // Arrange
    const bills = [bill('2026-10-03'), bill(null)];
    // Act
    const paid = paidCentsOf(bills, [payment('2026-11-20')]);
    // Assert
    expect(paid).toEqual([100000, 0]);
  });

  it('should_keep_the_reported_value_when_there_are_no_payments', () => {
    // Arrange
    const bills = [bill('2026-10-03', { paidCents: 5000 })];
    // Act
    const paid = paidCentsOf(bills, []);
    // Assert
    expect(paid).toEqual([5000]);
  });

  it('should_return_no_bills_when_the_card_has_none', () => {
    // Arrange
    const payments = [payment('2026-10-10')];
    // Act
    const applied = applyCardPayments([], payments);
    // Assert
    expect(applied).toEqual([]);
  });
});

function settledCentsOf(
  bills: readonly StoredBill[],
  payments: readonly CardPayment[],
  refunds: readonly CardPayment[],
): number[] {
  return settleWithRefunds(applyCardPayments(bills, payments), payments, refunds).map(
    (settled) => settled.paidCents,
  );
}

describe('settleWithRefunds', () => {
  it('should_settle_the_bill_when_the_refund_completes_the_payment', () => {
    // Arrange
    const bills = [bill('2026-08-11', { totalCents: 150893 })];
    const payments = [payment('2026-08-18', 145345)];
    const refunds = [payment('2026-08-13', 5548)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([150893]);
  });

  it('should_settle_the_bill_when_two_refunds_complete_the_payment', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-12', 3000), payment('2026-08-18', 2000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_settle_the_bill_when_only_the_bank_reported_value_completes_the_total', () => {
    // Arrange
    const bills = [bill('2026-08-11', { paidCents: 95000 })];
    const payments = [payment('2026-08-18', 30000)];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_keep_the_paid_value_when_the_refund_is_one_cent_short', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-13', 4999)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([95000]);
  });

  it('should_keep_the_paid_value_when_the_refund_is_larger_than_the_difference', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-13', 8000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([95000]);
  });

  it('should_not_add_the_refund_when_the_total_was_paid_in_full', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18')];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_not_settle_the_bill_when_there_is_a_refund_but_no_payment', () => {
    // Arrange
    const bills = [bill('2026-08-11', { totalCents: 5000 })];
    const payments: CardPayment[] = [];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([0]);
  });

  it('should_ignore_the_refund_when_it_came_on_the_closing_date', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-11', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([95000]);
  });

  it('should_keep_the_bill_settled_when_another_refund_comes_after_the_payment', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-13', 5000), payment('2026-08-25', 7000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([100000]);
  });

  it('should_ignore_the_payment_when_it_belongs_to_the_next_cycle', () => {
    // Arrange
    const bills = [bill('2026-08-11'), bill('2026-09-11')];
    const payments = [payment('2026-09-18', 95000)];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([0, 95000]);
  });

  it('should_keep_the_paid_value_when_the_bill_has_no_closing_date', () => {
    // Arrange
    const bills = [bill(null, { paidCents: 95000 })];
    const payments = [payment('2026-08-18', 95000)];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([95000]);
  });

  it('should_keep_the_paid_value_when_there_are_no_refunds', () => {
    // Arrange
    const bills = [bill('2026-08-11')];
    const payments = [payment('2026-08-18', 95000)];
    const refunds: CardPayment[] = [];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([95000]);
  });

  it('should_return_no_bills_when_the_card_has_none', () => {
    // Arrange
    const bills: StoredBill[] = [];
    const payments = [payment('2026-08-18')];
    const refunds = [payment('2026-08-13', 5000)];
    // Act
    const paid = settledCentsOf(bills, payments, refunds);
    // Assert
    expect(paid).toEqual([]);
  });
});

function debit(overrides: Partial<AccountDebit> = {}): AccountDebit {
  return {
    transactionId: 'debit-1',
    cardId: 'card-a',
    date: '2026-10-10',
    amountCents: 100000,
    ...overrides,
  };
}

describe('findBillsPaidByDebit', () => {
  it('should_pay_the_bill_when_the_debit_has_the_exact_total_in_the_cycle', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill('2026-10-03')]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, [debit()]);
    // Assert
    expect([...paidIds]).toEqual(['bill-2026-10-03']);
  });

  it('should_ignore_the_debit_when_it_differs_by_one_cent', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill('2026-10-03')]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, [debit({ amountCents: 99999 })]);
    // Assert
    expect(paidIds.size).toBe(0);
  });

  it('should_ignore_the_debit_when_it_was_made_on_the_closing_date', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill('2026-10-03')]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, [debit({ date: '2026-10-03' })]);
    // Assert
    expect(paidIds.size).toBe(0);
  });

  it('should_pay_only_the_bill_of_the_cycle_when_two_bills_have_the_same_total', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill('2026-10-03'), bill('2026-11-03')]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, [debit({ date: '2026-11-10' })]);
    // Assert
    expect([...paidIds]).toEqual(['bill-2026-11-03']);
  });

  it('should_pay_no_bill_when_the_same_debit_fits_two_cards', () => {
    // Arrange
    const billsByCard = new Map([
      ['card-a', [bill('2026-10-03', { id: 'bill-a' })]],
      ['card-b', [bill('2026-10-03', { id: 'bill-b' })]],
    ]);
    const debits = [debit({ cardId: 'card-a' }), debit({ cardId: 'card-b' })];
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, debits);
    // Assert
    expect(paidIds.size).toBe(0);
  });

  it('should_ignore_the_debit_when_the_bill_has_no_closing_date', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill(null)]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, [debit()]);
    // Assert
    expect(paidIds.size).toBe(0);
  });

  it('should_return_no_bills_when_there_are_no_debits', () => {
    // Arrange
    const billsByCard = new Map([['card-a', [bill('2026-10-03')]]]);
    // Act
    const paidIds = findBillsPaidByDebit(billsByCard, []);
    // Assert
    expect(paidIds.size).toBe(0);
  });
});

describe('settleWithDebits', () => {
  const CLOSING_DATE = '2026-10-03';
  const DEBITED = new Set([bill(CLOSING_DATE).id]);

  it.each([
    ['nothing', 0, { paidCents: 100000, unreleasedCents: 100000 }],
    ['part_of_it', 30000, { paidCents: 100000, unreleasedCents: 70000 }],
    ['all_of_it', 100000, { paidCents: 100000, unreleasedCents: 0 }],
    ['more_than_it', 120000, { paidCents: 120000, unreleasedCents: 0 }],
  ])(
    'should_keep_the_missing_value_unreleased_when_the_card_shows_%s',
    (_case, paidCents, settled) => {
      // Arrange
      const bills = [bill(CLOSING_DATE, { paidCents })];
      // Act & Assert
      expect(settleWithDebits(bills, DEBITED)).toMatchObject([settled]);
    },
  );

  it('should_keep_the_bill_as_it_is_when_the_account_did_not_pay_it', () => {
    // Arrange
    const bills = [bill(CLOSING_DATE, { paidCents: 30000 })];
    // Act & Assert
    expect(settleWithDebits(bills, new Set())).toMatchObject([
      { paidCents: 30000, unreleasedCents: 0 },
    ]);
  });
});

describe('oldestClosingDate', () => {
  it('should_return_the_earliest_closing_date_when_bills_are_out_of_order', () => {
    // Arrange
    const bills = [bill('2026-11-03'), bill(null), bill('2026-10-03')];
    // Act
    const oldest = oldestClosingDate(bills);
    // Assert
    expect(oldest).toBe('2026-10-03');
  });

  it('should_return_null_when_no_bill_has_a_closing_date', () => {
    // Arrange
    const bills = [bill(null)];
    // Act
    const oldest = oldestClosingDate(bills);
    // Assert
    expect(oldest).toBeNull();
  });
});
