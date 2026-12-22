import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Transaction } from '@/lib/api/transactions';
import { BRANDS } from '@/lib/brands/brands';

import { TransactionIcon } from './transaction-icon';

const GROCERIES = {
  id: crypto.randomUUID(),
  name: 'Mercado',
  icon: 'shopping-cart',
  kind: 'expense',
};

function transaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    date: '2026-11-03',
    description: 'Compra',
    amountCents: -1000,
    status: 'posted',
    source: 'open_finance',
    category: null,
    categorySource: 'none',
    isAutoReviewed: false,
    account: { id: crypto.randomUUID(), name: 'Cartão', type: 'credit_card', brandId: 'picpay' },
    merchantBrandId: null,
    installmentNumber: null,
    installmentTotal: null,
    installmentPurchaseId: null,
    possibleDuplicateOfId: null,
    note: null,
    tags: [],
    ...overrides,
  };
}

const SPOTIFY_LOGO = BRANDS['spotify']?.logo;
const PICPAY_LOGO = BRANDS['picpay']?.logo;

/** Os logos, na ordem: o ícone principal primeiro, o selo do banco depois. */
function logosOf(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'));
}

describe('TransactionIcon', () => {
  it('should_show_merchant_logo_with_bank_badge_when_both_are_known', () => {
    // Arrange
    const spotify = transaction({ description: 'EBN *SPOTIFY', merchantBrandId: 'spotify' });
    // Act
    const { container } = render(<TransactionIcon transaction={spotify} />);
    // Assert
    expect(logosOf(container)).toEqual([SPOTIFY_LOGO, PICPAY_LOGO]);
  });

  it('should_show_category_icon_with_bank_badge_when_merchant_is_not_recognized', () => {
    // Arrange
    const groceries = transaction({ category: { ...GROCERIES, kind: 'expense' } });
    // Act
    const { container } = render(<TransactionIcon transaction={groceries} />);
    // Assert
    expect({
      logos: logosOf(container),
      hasCategoryIcon: container.querySelector('svg') !== null,
    }).toEqual({ logos: [PICPAY_LOGO], hasCategoryIcon: true });
  });

  it('should_show_no_badge_when_account_has_no_bank_brand', () => {
    // Arrange
    const cash = transaction({
      source: 'manual',
      account: { id: crypto.randomUUID(), name: 'Dinheiro', type: 'cash', brandId: null },
    });
    // Act
    const { container } = render(<TransactionIcon transaction={cash} />);
    // Assert
    expect(logosOf(container)).toEqual([]);
  });

  it('should_fall_back_to_category_icon_when_front_does_not_know_the_brand', () => {
    // Arrange
    const unknown = transaction({
      merchantBrandId: 'nova-marca',
      account: { id: crypto.randomUUID(), name: 'Conta', type: 'checking', brandId: 'nova' },
    });
    // Act
    const { container } = render(<TransactionIcon transaction={unknown} />);
    // Assert
    expect({
      logos: logosOf(container),
      hasCategoryIcon: container.querySelector('svg') !== null,
    }).toEqual({ logos: [], hasCategoryIcon: true });
  });

  it('should_keep_transfer_arrows_when_transfer_mentions_a_brand', () => {
    // Arrange
    const transfer = transaction({
      merchantBrandId: 'spotify',
      category: {
        id: crypto.randomUUID(),
        name: 'Pagamento de fatura',
        icon: 'credit-card',
        kind: 'transfer',
      },
    });
    // Act
    const { container } = render(<TransactionIcon transaction={transfer} />);
    // Assert
    expect(logosOf(container)).toEqual([PICPAY_LOGO]);
  });

  it('should_hide_logos_from_screen_readers_when_rendered', () => {
    // Arrange
    const spotify = transaction({ merchantBrandId: 'spotify' });
    // Act
    const { container } = render(<TransactionIcon transaction={spotify} />);
    // Assert
    expect(
      [...container.querySelectorAll('img')].every(
        (image) => image.getAttribute('aria-hidden') === 'true' && image.getAttribute('alt') === '',
      ),
    ).toBe(true);
  });
});
