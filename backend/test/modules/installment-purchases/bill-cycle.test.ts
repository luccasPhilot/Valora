import { describe, expect, it } from 'vitest';

import {
  assignBill,
  openBillMonth,
} from '../../../src/modules/installment-purchases/bill-cycle.js';
import { DECEMBER_BILL } from './installment-builder.js';

const TODAY = '2026-12-21';
const NOVEMBER_BILL = {
  closingDate: '2026-11-11',
  dueDate: '2026-11-18',
  status: 'overdue',
} as const;

describe('assignBill', () => {
  it.each([
    ['before_the_closing', '2026-12-02', '2026-12-01'],
    ['on_the_closing_day', '2026-12-11', '2026-12-01'],
    ['on_the_previous_closing_day', '2026-11-11', '2026-11-01'],
    ['right_after_the_previous_closing', '2026-11-12', '2026-12-01'],
  ])('should_use_the_stored_bill_when_the_charge_is_%s', (_case, chargeDate, month) => {
    // Arrange: a ordem das faturas não importa.
    const bills = [DECEMBER_BILL, NOVEMBER_BILL];
    // Act
    const assigned = assignBill(chargeDate, bills, TODAY);
    // Assert
    expect(assigned).toMatchObject({ month, isEstimated: false });
  });

  it.each([
    ['paid', true],
    ['open', false],
    ['overdue', false],
  ] as const)('should_follow_the_bill_status_when_the_bill_is_%s', (status, isPaid) => {
    // Arrange
    const bills = [{ ...DECEMBER_BILL, status }];
    // Act
    const assigned = assignBill('2026-12-02', bills, TODAY);
    // Assert
    expect(assigned.isPaid).toBe(isPaid);
  });

  it.each([
    ['2026-12-17', '2027-01-01'],
    ['2027-01-11', '2027-01-01'],
    ['2027-01-17', '2027-02-01'],
    ['2027-12-17', '2028-01-01'],
  ])('should_estimate_the_bill_when_no_stored_one_covers_%s', (chargeDate, month) => {
    // Arrange
    const bills = [DECEMBER_BILL];
    // Act
    const assigned = assignBill(chargeDate, bills, TODAY);
    // Assert
    expect(assigned).toEqual({ month, isEstimated: true, isPaid: false });
  });

  it.each([
    ['2027-01-18', false],
    ['2027-01-19', true],
  ])('should_compare_the_estimated_due_date_when_today_is_%s', (today, isPaid) => {
    // Arrange
    const bills = [DECEMBER_BILL];
    // Act
    const assigned = assignBill('2026-12-17', bills, today);
    // Assert
    expect(assigned.isPaid).toBe(isPaid);
  });

  it.each([
    ['2027-02-28', '2027-03-01'],
    ['2027-03-01', '2027-04-01'],
    ['2027-03-31', '2027-04-01'],
  ])(
    'should_close_on_the_last_day_of_short_months_when_the_card_closes_on_the_31st_and_the_charge_is_%s',
    (chargeDate, month) => {
      // Arrange
      const bills = [{ closingDate: '2027-01-31', dueDate: '2027-02-07', status: 'open' }] as const;
      // Act
      const assigned = assignBill(chargeDate, bills, '2027-01-31');
      // Assert
      expect(assigned.month).toBe(month);
    },
  );

  it.each([
    ['no_bills', []],
    ['only_bills_without_closing', [{ ...DECEMBER_BILL, closingDate: null }]],
  ])('should_use_the_month_of_the_charge_when_the_card_has_%s', (_case, bills) => {
    // Arrange & Act
    const assigned = assignBill('2026-12-17', bills, TODAY);
    // Assert
    expect(assigned).toEqual({ month: '2026-12-01', isEstimated: true, isPaid: false });
  });

  it('should_count_as_paid_when_the_card_has_no_bills_and_the_month_is_over', () => {
    // Arrange & Act
    const assigned = assignBill('2026-12-17', [], '2027-01-01');
    // Assert
    expect(assigned.isPaid).toBe(true);
  });
});

describe('openBillMonth', () => {
  it.each([
    ['the_last_bill_was_paid_before_it_was_due', '2026-12-15', '2027-01-01'],
    ['the_last_bill_is_due_already', '2026-12-22', '2027-01-01'],
    ['the_next_bill_is_due_today', '2027-01-18', '2027-01-01'],
    ['the_next_due_date_is_over', '2027-01-19', '2027-02-01'],
    ['the_bank_stopped_sending_bills', '2027-04-20', '2027-05-01'],
  ])('should_be_the_next_bill_not_due_yet_when_%s', (_case, today, month) => {
    // Arrange: a ordem das faturas não importa.
    const bills = [DECEMBER_BILL, NOVEMBER_BILL];
    // Act & Assert
    expect(openBillMonth(bills, today)).toBe(month);
  });

  it.each([
    ['2027-02-28', '2027-02-01'],
    ['2027-03-01', '2027-03-01'],
    ['2027-03-31', '2027-03-01'],
  ])(
    'should_use_the_last_day_of_short_months_when_the_card_is_due_on_the_31st_on_%s',
    (today, month) => {
      // Arrange
      const bills = [{ closingDate: '2027-01-24', dueDate: '2027-01-31', status: 'paid' }] as const;
      // Act & Assert
      expect(openBillMonth(bills, today)).toBe(month);
    },
  );

  it.each([
    ['no_bills', []],
    ['only_bills_without_closing', [{ ...DECEMBER_BILL, closingDate: null }]],
  ])('should_be_the_current_month_when_the_card_has_%s', (_case, bills) => {
    // Arrange, Act & Assert
    expect(openBillMonth(bills, TODAY)).toBe('2026-12-01');
  });

  it('should_be_the_bill_of_a_purchase_when_it_was_made_after_the_last_closing', () => {
    // Arrange
    const bills = [DECEMBER_BILL];
    // Act
    const { month } = assignBill('2026-12-17', bills, TODAY);
    // Assert
    expect(openBillMonth(bills, TODAY)).toBe(month);
  });
});
