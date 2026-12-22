import { describe, expect, it } from 'vitest';

import {
  calculateAccountTotals,
  sumOpenBills,
} from '../../../src/modules/accounts/account-totals.js';

type AccountForTotals = Parameters<typeof calculateAccountTotals>[0][number];

const CHECKING: AccountForTotals = {
  type: 'checking',
  isHidden: false,
  balanceCents: 300000,
  availableLimitCents: null,
};
const SAVINGS: AccountForTotals = {
  type: 'savings',
  isHidden: false,
  balanceCents: 185032,
  availableLimitCents: null,
};
const CREDIT_CARD: AccountForTotals = {
  type: 'credit_card',
  isHidden: false,
  balanceCents: 90000,
  availableLimitCents: 410000,
};
const CASH: AccountForTotals = {
  type: 'cash',
  isHidden: false,
  balanceCents: null,
  availableLimitCents: null,
};

describe('calculateAccountTotals', () => {
  it('should_sum_checking_and_savings_balances_when_a_card_exists', () => {
    // Arrange
    const accounts = [CHECKING, SAVINGS, CREDIT_CARD];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.totalBalanceCents).toBe(485032);
  });

  it('should_sum_the_used_limit_of_the_cards_when_they_are_not_hidden', () => {
    // Arrange
    const accounts = [CHECKING, CREDIT_CARD, { ...CREDIT_CARD, balanceCents: 15000 }];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.creditCardDebtCents).toBe(105000);
  });

  it('should_sum_the_available_limit_of_the_cards_when_they_are_not_hidden', () => {
    // Arrange
    const accounts = [CREDIT_CARD, { ...CREDIT_CARD, availableLimitCents: 90000 }];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.availableCreditCents).toBe(500000);
  });

  it('should_leave_a_hidden_account_out_of_the_balance_when_it_is_hidden', () => {
    // Arrange
    const accounts = [CHECKING, { ...SAVINGS, isHidden: true }];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.totalBalanceCents).toBe(300000);
  });

  it('should_leave_a_hidden_card_out_of_debt_and_limit_when_it_is_hidden', () => {
    // Arrange
    const accounts = [{ ...CREDIT_CARD, isHidden: true }];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals).toEqual({
      totalBalanceCents: 0,
      creditCardDebtCents: 0,
      availableCreditCents: 0,
    });
  });

  it('should_reduce_the_total_when_the_checking_account_is_in_overdraft', () => {
    // Arrange
    const accounts = [
      { ...CHECKING, balanceCents: -20000 },
      { ...SAVINGS, balanceCents: 100000 },
    ];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.totalBalanceCents).toBe(80000);
  });

  it('should_ignore_the_cash_account_when_it_has_no_balance', () => {
    // Arrange
    const accounts = [CHECKING, CASH];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals.totalBalanceCents).toBe(300000);
  });

  it('should_return_zeros_when_there_are_no_accounts', () => {
    // Arrange
    const accounts: AccountForTotals[] = [];
    // Act
    const totals = calculateAccountTotals(accounts);
    // Assert
    expect(totals).toEqual({
      totalBalanceCents: 0,
      creditCardDebtCents: 0,
      availableCreditCents: 0,
    });
  });
});

describe('sumOpenBills', () => {
  const GOLD = { isHidden: false, currentBillCents: 13068 };
  const ELITE = { isHidden: false, currentBillCents: 9091 };
  const NOT_A_CARD = { isHidden: false, currentBillCents: null };

  it.each([
    ['there_are_two_cards_and_a_checking_account', [GOLD, ELITE, NOT_A_CARD], 22159],
    ['one_of_the_cards_is_hidden', [GOLD, { ...ELITE, isHidden: true }], 13068],
    ['there_are_no_accounts', [], 0],
  ])('should_sum_the_current_bills_of_visible_cards_when_%s', (_case, accounts, expected) => {
    // Arrange, Act & Assert
    expect(sumOpenBills(accounts)).toBe(expected);
  });
});
