import { describe, expect, it } from 'vitest';

import {
  detectSubscriptions,
  findActiveSubscriptions,
} from '../../../../src/modules/alerts/detectors/subscriptions.js';
import { chargeRow } from './charge-row-builder.js';

const TODAY = '2026-11-10';

function monthly(dates: readonly string[], overrides: Parameters<typeof chargeRow>[0] = {}) {
  return dates.map((date) =>
    chargeRow({
      date,
      description: 'Streaming Exemplo',
      descriptionNormalized: 'STREAMING EXEMPLO',
      amountCents: -3990,
      ...overrides,
    }),
  );
}

function charge(
  date: string,
  descriptionNormalized: string,
  overrides: Parameters<typeof chargeRow>[0] = {},
) {
  return chargeRow({
    date,
    description: descriptionNormalized,
    descriptionNormalized,
    amountCents: -3990,
    ...overrides,
  });
}

describe('detectSubscriptions', () => {
  it('should_detect_a_subscription_when_three_monthly_charges_are_in_sequence', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_link_the_alert_to_the_most_recent_charge_and_use_a_key_by_merchant', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05']);
    // Act
    const [situation] = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situation).toMatchObject({
      type: 'subscription_detected',
      dedupeKey: 'subscription_detected:STREAMING',
      message: 'Assinatura detectada: Streaming Exemplo',
      transactionId: rows[2]?.id,
    });
  });

  it('should_detect_when_the_intervals_are_25_and_35_days', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-08-26', '2026-09-30']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_not_detect_when_an_interval_is_24_days', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-08-25', '2026-09-29']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_an_interval_is_36_days', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-09-06', '2026-10-06']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_detect_when_the_last_charge_is_45_days_old', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-09-01', '2026-09-26']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_not_detect_when_the_last_charge_is_46_days_old', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-09-01', '2026-09-25']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_there_are_only_two_charges', () => {
    // Arrange
    const rows = monthly(['2026-09-04', '2026-10-05']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_intervals_are_irregular', () => {
    // Arrange
    const rows = monthly(['2026-08-01', '2026-08-11', '2026-10-10']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_amounts_are_different', () => {
    // Arrange
    const rows = [
      ...monthly(['2026-08-05'], { amountCents: -3990 }),
      ...monthly(['2026-09-04'], { amountCents: -4190 }),
      ...monthly(['2026-10-05'], { amountCents: -4390 }),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_subscription_ended_100_days_ago', () => {
    // Arrange
    const rows = monthly(['2026-05-01', '2026-05-31', '2026-07-02']);
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_monthly_charges_are_pix_transfers', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], {
      amountCents: -3000,
      pluggyCategory: 'Transfer - PIX',
    });
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_monthly_charge_is_a_385_fee', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], { amountCents: -385 });
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_not_detect_when_the_charges_are_manual_entries', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], { source: 'manual' });
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_keep_the_same_key_when_a_fourth_charge_arrives', () => {
    // Arrange
    const threeCharges = monthly(['2026-08-05', '2026-09-04', '2026-10-05']);
    const fourCharges = monthly(['2026-08-05', '2026-09-04', '2026-10-05', '2026-11-05']);
    // Act
    const keyWithThree = detectSubscriptions(threeCharges, TODAY)[0]?.dedupeKey;
    const keyWithFour = detectSubscriptions(fourCharges, TODAY)[0]?.dedupeKey;
    // Assert
    expect(keyWithFour).toBe(keyWithThree);
  });

  it('should_detect_charges_from_different_accounts_as_one_subscription', () => {
    // Arrange
    const rows = [
      ...monthly(['2026-08-05'], { accountId: 'account-a' }),
      ...monthly(['2026-09-04'], { accountId: 'account-b' }),
      ...monthly(['2026-10-05'], { accountId: 'account-a' }),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_detect_when_the_card_changed_and_the_description_lost_the_city', () => {
    // Arrange
    const rows = [
      charge('2026-08-05', 'STREAMING.COM/BILL SAO PAULO BRA', { accountId: 'account-a' }),
      charge('2026-09-04', 'STREAMING.COM/BILL SAO PAULO BRA', { accountId: 'account-a' }),
      charge('2026-10-05', 'STREAMING.COM/BILL', { accountId: 'account-b' }),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_detect_when_the_intermediary_and_the_city_vary', () => {
    // Arrange
    const rows = [
      charge('2026-08-05', 'DM STREAMING STOCKHOLM BRA'),
      charge('2026-09-04', 'DL STREAMING P47A1 SAO PAULO BRA'),
      charge('2026-10-05', 'EBN*STREAMING'),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_not_detect_when_the_pix_receivers_are_different', () => {
    // Arrange
    const rows = [
      charge('2026-08-05', 'PIX ENVIADO - LOJA UM'),
      charge('2026-09-04', 'PIX ENVIADO - PADARIA DOIS'),
      charge('2026-10-05', 'PIX ENVIADO - OFICINA TRES'),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it('should_detect_when_pluggy_says_transfer_but_the_category_is_subscriptions', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], {
      pluggyCategory: 'Transfers',
      categorySeedKey: 'subscriptions',
    });
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(1);
  });

  it('should_not_detect_when_the_category_is_transport', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], {
      amountCents: -10000,
      categorySeedKey: 'transport',
    });
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it.each([
    [[-10000, -11000, -10000], 1],
    [[-10000, -9000, -9000], 1],
    [[-10000, -10000, -11001], 0],
    [[-10000, -10000, -8999], 0],
  ])('should_tolerate_10_percent_in_subscriptions_when_amounts_are_%j', (amounts, expected) => {
    // Arrange
    const dates = ['2026-08-05', '2026-09-04', '2026-10-05'];
    const rows = dates.flatMap((date, index) =>
      monthly([date], { amountCents: amounts[index] ?? 0, categorySeedKey: 'subscriptions' }),
    );
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toHaveLength(expected);
  });

  it('should_not_tolerate_a_difference_when_only_one_charge_is_in_subscriptions', () => {
    // Arrange
    const rows = [
      ...monthly(['2026-08-05', '2026-09-04'], { amountCents: -10000 }),
      ...monthly(['2026-10-05'], { amountCents: -10500, categorySeedKey: 'subscriptions' }),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });

  it.each(['2026-08-20', '2026-09-02', '2026-09-04', '2026-09-07'])(
    'should_keep_the_sequence_when_there_is_an_extra_charge_on_%s',
    (extraDate) => {
      // Arrange
      const rows = monthly(['2026-08-05', '2026-09-04', extraDate, '2026-10-05']);
      // Act
      const subscriptions = findActiveSubscriptions(rows, TODAY);
      // Assert
      expect(subscriptions.map(({ chargesCount }) => chargesCount)).toEqual([3]);
    },
  );

  it('should_return_a_single_alert_for_the_latest_charge_when_a_merchant_has_two_subscriptions', () => {
    // Arrange
    const rows = [
      ...monthly(['2026-08-05', '2026-09-04', '2026-10-05'], { amountCents: -3990 }),
      ...monthly(['2026-08-10', '2026-09-09', '2026-10-10'], { amountCents: -1990 }),
    ];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations.map(({ transactionId }) => transactionId)).toEqual([rows[5]?.id]);
  });

  it('should_return_nothing_when_there_are_no_rows', () => {
    // Arrange
    const rows: Parameters<typeof detectSubscriptions>[0] = [];
    // Act
    const situations = detectSubscriptions(rows, TODAY);
    // Assert
    expect(situations).toEqual([]);
  });
});

describe('findActiveSubscriptions', () => {
  it('should_return_the_latest_charge_count_and_positive_amount_when_a_subscription_is_active', () => {
    // Arrange
    const rows = monthly(['2026-07-06', '2026-08-05', '2026-09-04', '2026-10-05']);
    // Act
    const [subscription] = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscription).toMatchObject({
      amountCents: 3990,
      chargesCount: 4,
      latestCharge: { id: rows[3]?.id },
    });
  });

  it('should_return_one_subscription_per_merchant', () => {
    // Arrange
    const rows = [
      ...monthly(['2026-08-05', '2026-09-04', '2026-10-05']),
      ...monthly(['2026-08-10', '2026-09-09', '2026-10-10'], {
        description: 'Musica Exemplo',
        descriptionNormalized: 'MUSICA EXEMPLO',
        amountCents: -2190,
      }),
    ];
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions).toHaveLength(2);
  });

  it('should_keep_two_subscriptions_of_the_same_merchant_apart_when_the_day_and_amount_match', () => {
    // Arrange
    const first = ['2026-06-05', '2026-07-05', '2026-08-04', '2026-09-04', '2026-10-05'];
    const rows = [
      ...first.map((date) => charge(date, 'ACADEMIA EXEMPLO PESSOA UM')),
      charge('2026-08-03', 'ACADEMIA EXEMPLO'),
      ...['2026-09-04', '2026-10-05'].map((date) => charge(date, 'ACADEMIA EXEMPLO PESSOA DOIS')),
    ];
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    const reversed = findActiveSubscriptions([...rows].reverse(), TODAY);
    // Assert
    const counts = subscriptions.map(({ latestCharge, chargesCount }) => [
      latestCharge.descriptionNormalized,
      chargesCount,
    ]);
    expect(counts.sort()).toEqual([
      ['ACADEMIA EXEMPLO PESSOA DOIS', 3],
      ['ACADEMIA EXEMPLO PESSOA UM', 5],
    ]);
    expect(reversed).toEqual(subscriptions);
  });

  it('should_keep_the_sequence_when_the_extra_charge_has_the_amount_of_the_next_month', () => {
    // Arrange
    const inSubscriptions = (date: string, amountCents: number) =>
      charge(date, 'STREAMING', { amountCents, categorySeedKey: 'subscriptions' });
    const rows = [
      inSubscriptions('2026-08-05', -10000),
      inSubscriptions('2026-09-04', -10000),
      inSubscriptions('2026-09-06', -10500),
      inSubscriptions('2026-10-05', -10500),
    ];
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions).toEqual([{ latestCharge: rows[3], amountCents: 10500, chargesCount: 3 }]);
  });

  it('should_keep_the_whole_sequence_when_the_extra_charge_has_the_description_of_the_new_card', () => {
    // Arrange
    const oldCard = ['2026-06-05', '2026-07-05', '2026-08-05', '2026-09-04'];
    const rows = [
      ...oldCard.map((date) => charge(date, 'STREAMING SAO PAULO BRA')),
      charge('2026-09-06', 'STREAMING PLANO'),
      charge('2026-10-05', 'STREAMING PLANO'),
    ];
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions.map(({ chargesCount }) => chargesCount)).toEqual([5]);
  });

  it('should_keep_two_subscriptions_apart_when_only_one_was_charged_this_month', () => {
    // Arrange
    const first = ['2026-06-05', '2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05'];
    const second = ['2026-09-03', '2026-10-03', '2026-11-03'];
    const rows = [
      ...first.map((date) => charge(date, 'ACADEMIA EXEMPLO PESSOA UM')),
      ...second.map((date) => charge(date, 'ACADEMIA EXEMPLO PESSOA DOIS')),
    ];
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions.map(({ chargesCount }) => chargesCount)).toEqual([3, 5]);
  });

  it('should_ignore_installments', () => {
    // Arrange
    const rows = monthly(['2026-08-05', '2026-09-04', '2026-10-05'], { installmentTotal: 12 });
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions).toEqual([]);
  });

  it('should_return_nothing_when_only_the_old_sequence_ended', () => {
    // Arrange
    const rows = monthly(['2026-03-01', '2026-03-31', '2026-04-30']);
    // Act
    const subscriptions = findActiveSubscriptions(rows, TODAY);
    // Assert
    expect(subscriptions).toEqual([]);
  });
});
