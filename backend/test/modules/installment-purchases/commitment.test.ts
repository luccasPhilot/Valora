import { describe, expect, it } from 'vitest';

import {
  buildCommitment,
  sumByBillMonth,
} from '../../../src/modules/installment-purchases/commitment.js';
import { buildSchedules } from '../../../src/modules/installment-purchases/installment-schedule.js';
import type { InstallmentTransaction } from '../../../src/modules/installment-purchases/purchase-grouping.js';
import { CARD_ID, DECEMBER_BILL, installment } from './installment-builder.js';

const TODAY = '2026-12-21';
const LIMITS = new Map([[CARD_ID, 386000]]);

function schedulesOf(...transactions: InstallmentTransaction[]) {
  return buildSchedules(transactions, new Map([[CARD_ID, [DECEMBER_BILL]]]), TODAY);
}

const FINISHED = [1, 2].map((installmentNumber) =>
  installment({
    id: `finished-${String(installmentNumber)}`,
    descriptionNormalized: 'LOJA QUITADA',
    purchaseDate: '2026-11-02',
    date: `2026-1${String(installmentNumber - 1)}-02`,
    installmentNumber,
    installmentTotal: 2,
  }),
);

describe('buildCommitment', () => {
  it('should_sum_the_december_purchase_when_it_is_the_only_active_one', () => {
    // Arrange
    const schedules = schedulesOf(installment(), ...FINISHED);
    // Act
    const commitment = buildCommitment(schedules, LIMITS, TODAY);
    // Assert
    expect(commitment).toEqual({
      months: ['2027-01-01', '2027-02-01', '2027-03-01'].map((month) => ({
        month,
        totalCents: 13068,
        isEstimated: true,
      })),
      remainingCents: 39204,
      activeCount: 1,
      lastMonth: '2027-03-01',
      cards: [
        {
          accountId: CARD_ID,
          remainingCents: 39204,
          creditLimitCents: 386000,
          limitPercent: 10.2,
        },
      ],
    });
  });

  it('should_be_empty_when_every_purchase_is_finished', () => {
    // Arrange
    const schedules = schedulesOf(...FINISHED);
    // Act
    const commitment = buildCommitment(schedules, LIMITS, TODAY);
    // Assert
    expect(commitment).toEqual({
      months: [],
      remainingCents: 0,
      activeCount: 0,
      lastMonth: null,
      cards: [],
    });
  });

  it.each([null, 0])('should_have_no_percent_when_the_card_limit_is_%s', (limit) => {
    // Arrange
    const schedules = schedulesOf(installment());
    // Act
    const { cards } = buildCommitment(schedules, new Map([[CARD_ID, limit]]), TODAY);
    // Assert
    expect(cards[0]?.limitPercent).toBeNull();
  });

  it('should_list_the_card_that_owes_the_most_first_when_there_are_two_cards', () => {
    // Arrange
    const schedules = schedulesOf(
      installment(),
      installment({ id: 'bigger', accountId: 'black', amountCents: -50000 }),
    );
    // Act
    const { cards } = buildCommitment(schedules, LIMITS, TODAY);
    // Assert
    expect(cards.map(({ accountId }) => accountId)).toEqual(['black', CARD_ID]);
  });
});

describe('sumByBillMonth', () => {
  it('should_sum_purchases_when_their_installments_fall_in_the_same_bill', () => {
    // Arrange
    const schedules = schedulesOf(
      installment(),
      installment({ id: 'y', descriptionNormalized: 'LOJA Y', amountCents: -2500 }),
    );
    // Act
    const [january] = sumByBillMonth(
      schedules.flatMap(({ installments }) => installments),
      TODAY,
    );
    // Assert
    expect(january).toEqual({ month: '2027-01-01', totalCents: 15568, isEstimated: true });
  });

  it('should_stop_eleven_months_ahead_when_the_plan_is_longer', () => {
    // Arrange
    const [schedule] = schedulesOf(installment({ date: '2026-12-01', installmentTotal: 24 }));
    // Act
    const months = sumByBillMonth(schedule?.installments ?? [], TODAY).map(({ month }) => month);
    // Assert
    expect([months.length, months.at(0), months.at(-1)]).toEqual([12, '2026-12-01', '2027-11-01']);
  });

  it('should_skip_past_months_when_the_bill_already_expired', () => {
    // Arrange
    const [schedule] = schedulesOf(installment({ date: '2026-12-17' }));
    // Act
    const months = sumByBillMonth(schedule?.installments ?? [], '2027-03-31');
    // Assert
    expect(months.map(({ month }) => month)).toEqual(['2027-03-01']);
  });
});
