import { describe, expect, it } from 'vitest';

import type { Account } from '@/lib/api/accounts';

import { holdingsOf } from './institution-holdings';

function account(type: Account['type']): Account {
  return {
    id: crypto.randomUUID(),
    name: 'Conta',
    type,
    lastDigits: null,
    balanceCents: 0,
    currentBillCents: null,
    creditLimitCents: null,
    availableLimitCents: null,
    isHidden: false,
    connection: null,
  };
}

describe('holdingsOf', () => {
  it('should_count_accounts_cards_and_investments_when_bank_has_all_three', () => {
    // Arrange
    const accounts = [account('checking'), account('credit_card'), account('credit_card')];
    // Act
    const labels = holdingsOf(accounts, 5).map(({ label }) => label);
    // Assert
    expect(labels).toEqual(['1 conta', '2 cartões', '5 investimentos']);
  });

  it('should_count_savings_as_account_when_bank_has_checking_and_savings', () => {
    // Arrange
    const accounts = [account('checking'), account('savings')];
    // Act
    const labels = holdingsOf(accounts, 0).map(({ label }) => label);
    // Assert
    expect(labels).toEqual(['2 contas']);
  });

  it('should_leave_out_cards_when_bank_has_no_card', () => {
    // Arrange
    const accounts = [account('checking')];
    // Act
    const kinds = holdingsOf(accounts, 3).map(({ kind }) => kind);
    // Assert
    expect(kinds).toEqual(['accounts', 'investments']);
  });

  it('should_use_singular_when_bank_has_one_card_and_one_investment', () => {
    // Arrange
    const accounts = [account('credit_card')];
    // Act
    const labels = holdingsOf(accounts, 1).map(({ label }) => label);
    // Assert
    expect(labels).toEqual(['1 cartão', '1 investimento']);
  });

  it('should_return_nothing_when_bank_has_no_accounts_and_no_investments', () => {
    // Act
    const holdings = holdingsOf([], 0);
    // Assert
    expect(holdings).toEqual([]);
  });
});
