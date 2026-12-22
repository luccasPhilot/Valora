import { describe, expect, it } from 'vitest';

import type { CycleBill } from '../../../src/modules/installment-purchases/bill-cycle.js';
import {
  buildSchedules,
  type PurchaseSchedule,
} from '../../../src/modules/installment-purchases/installment-schedule.js';
import type { InstallmentTransaction } from '../../../src/modules/installment-purchases/purchase-grouping.js';
import { CARD_ID, DECEMBER_BILL, installment } from './installment-builder.js';

const TODAY = '2026-12-21';

function scheduleOf(
  transactions: readonly InstallmentTransaction[],
  { bills = [DECEMBER_BILL], today = TODAY }: { bills?: readonly CycleBill[]; today?: string } = {},
): PurchaseSchedule {
  const [schedule] = buildSchedules(transactions, new Map([[CARD_ID, bills]]), today);
  if (!schedule) throw new Error('Teste: nenhuma compra montada');
  return schedule;
}

function monthlyBill(month: string, status: CycleBill['status'] = 'paid'): CycleBill {
  return { closingDate: `${month}-11`, dueDate: `${month}-18`, status };
}

const EAYZBASIC = [
  installment({ installmentNumber: 1, date: '2026-09-01', amountCents: -6000 }),
  installment({ installmentNumber: 2, date: '2026-10-02', amountCents: -5998 }),
  installment({ installmentNumber: 3, date: '2026-11-01', amountCents: -5998 }),
].map((transaction) => ({ ...transaction, purchaseDate: '2026-09-01' }));

const STARTED_BEFORE_HISTORY = [3, 4, 5, 6].map((installmentNumber) =>
  installment({
    installmentNumber,
    installmentTotal: 6,
    date: `2026-0${String(installmentNumber)}-05`,
    purchaseDate: '2026-01-05',
    amountCents: -9908,
  }),
);

describe('buildSchedules', () => {
  it('should_compute_the_totals_when_only_the_first_of_three_arrived', () => {
    // Arrange & Act
    const schedule = scheduleOf([installment()]);
    // Assert
    expect(schedule).toMatchObject({
      id: 'tx-1',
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
    });
  });

  it('should_project_one_installment_per_month_when_the_others_did_not_arrive', () => {
    // Arrange & Act
    const { installments } = scheduleOf([installment()]);
    // Assert
    const unpaid = { amountCents: 13068, isPaid: false, isEstimated: true };
    expect(installments).toEqual([
      {
        ...unpaid,
        number: 1,
        status: 'received',
        billMonth: '2027-01-01',
        date: '2026-12-17',
        transactionId: 'tx-1',
      },
      {
        ...unpaid,
        number: 2,
        status: 'projected',
        billMonth: '2027-02-01',
        date: '2027-01-17',
        transactionId: null,
      },
      {
        ...unpaid,
        number: 3,
        status: 'projected',
        billMonth: '2027-03-01',
        date: '2027-02-17',
        transactionId: null,
      },
    ]);
  });

  it('should_project_the_last_day_of_the_month_when_the_purchase_day_does_not_exist_there', () => {
    // Arrange & Act
    const { installments } = scheduleOf([installment({ date: '2027-01-31' })]);
    // Assert
    expect(installments.map(({ date }) => date)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
  });

  it('should_project_with_the_latest_amount_when_the_cents_differ', () => {
    // Arrange & Act
    const { installments } = scheduleOf(EAYZBASIC.slice(0, 2));
    // Assert
    expect(installments.map(({ amountCents }) => amountCents)).toEqual([6000, 5998, 5998]);
  });

  it('should_project_the_missing_number_when_there_is_a_gap_between_the_received_ones', () => {
    // Arrange & Act
    const { installments } = scheduleOf([EAYZBASIC[0], EAYZBASIC[2]].flatMap((tx) => tx ?? []));
    // Assert
    expect(installments[1]).toMatchObject({ status: 'projected', date: '2026-10-01' });
  });

  it('should_finish_the_purchase_when_every_installment_is_paid', () => {
    // Arrange
    const bills = ['2026-09', '2026-10', '2026-11'].map((month) => monthlyBill(month));
    // Act
    const schedule = scheduleOf(EAYZBASIC, { bills });
    // Assert
    expect(schedule).toMatchObject({
      status: 'finished',
      totalCents: 17996,
      paidCents: 17996,
      remainingCents: 0,
      paidCount: 3,
      lastMonth: '2026-11-01',
    });
  });

  it('should_stay_active_when_only_the_last_bill_is_not_paid', () => {
    // Arrange
    const bills = [monthlyBill('2026-09'), monthlyBill('2026-10'), monthlyBill('2026-11', 'open')];
    // Act
    const schedule = scheduleOf(EAYZBASIC, { bills });
    // Assert
    expect(schedule).toMatchObject({ status: 'active', remainingCents: 5998, paidCount: 2 });
  });

  it('should_count_the_older_installments_as_paid_when_they_are_before_the_history', () => {
    // Arrange & Act
    const { installments } = scheduleOf(STARTED_BEFORE_HISTORY);
    // Assert
    const beforeHistory = {
      amountCents: 9908,
      status: 'before_history',
      isPaid: true,
      billMonth: null,
      isEstimated: false,
      date: null,
      transactionId: null,
    };
    expect(installments.slice(0, 2)).toEqual([
      { ...beforeHistory, number: 1 },
      { ...beforeHistory, number: 2 },
    ]);
  });

  it('should_total_the_whole_purchase_when_it_started_before_the_history', () => {
    // Arrange & Act
    const { totalCents } = scheduleOf(STARTED_BEFORE_HISTORY);
    // Assert
    expect(totalCents).toBe(59448);
  });

  it('should_estimate_the_purchase_date_when_the_bank_did_not_inform_it', () => {
    // Arrange
    const third = installment({ installmentNumber: 3, date: '2026-12-31', purchaseDate: null });
    // Act
    const { purchaseDate } = scheduleOf([third]);
    // Assert
    expect(purchaseDate).toBe('2026-10-31');
  });

  it('should_use_only_the_bills_of_the_card_of_the_purchase', () => {
    // Arrange
    const billsByCard = new Map([['other-card', [monthlyBill('2027-01')]]]);
    // Act
    const [schedule] = buildSchedules([installment()], billsByCard, TODAY);
    // Assert
    expect(schedule?.installments[0]?.billMonth).toBe('2026-12-01');
  });
});
