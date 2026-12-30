import { describe, expect, it } from 'vitest';

import { PluggyClient, PluggyResponseError } from '../../../src/modules/sync/pluggy-client.js';
import type { SyncedTransaction } from '../../../src/modules/sync/sync.types.js';
import {
  buildBillFixture,
  FakePluggySdk,
  fixturesRecordedAt,
  loadPluggyFixtures,
  type PluggyBillFixture,
  type PluggyItemFixture,
  type PluggyTransactionFixture,
} from '../../helpers/fake-pluggy-sdk.js';
import { PLUGGY_INVESTMENT_SAMPLES } from '../../helpers/pluggy-investment-samples.js';

const WHOLE_YEAR = { from: '2025-01-01', to: '2026-12-31' };

function buildClient(fixtures: PluggyItemFixture[] = loadPluggyFixtures()): PluggyClient {
  return new PluggyClient(new FakePluggySdk(fixtures), () => fixturesRecordedAt(fixtures));
}

function fixtureAt(fixtures: readonly PluggyItemFixture[], index: number): PluggyItemFixture {
  const fixture = fixtures[index];
  if (!fixture) throw new Error(`Fixture: item ${index} não existe`);
  return fixture;
}

function firstTransactionOf(fixture: PluggyItemFixture): PluggyTransactionFixture {
  const [first] = fixture.transactions;
  if (!first) throw new Error('Fixture: item sem transações');
  return first;
}

// O cartão com mais transações: algumas contas das fixtures não têm nenhuma.
function busiestCardAccountIdOf(fixture: PluggyItemFixture): string {
  const transactionCount = (accountId: string) =>
    fixture.transactions.filter((transaction) => transaction.accountId === accountId).length;
  const [busiest] = fixture.accounts
    .filter((account) => account.type === 'CREDIT')
    .sort((left, right) => transactionCount(right.id) - transactionCount(left.id));
  if (!busiest) throw new Error('Fixture: item sem cartão');
  return busiest.id;
}

// O item 2 tem compras (DEBIT, positivas no Pluggy) e estornos (CREDIT, negativos) no cartão.
async function cardTransactions(type: 'DEBIT' | 'CREDIT'): Promise<SyncedTransaction[]> {
  const fixtures = loadPluggyFixtures();
  const itemWithCard = fixtureAt(fixtures, 1);
  const cardAccountId = busiestCardAccountIdOf(itemWithCard);
  const typeById = new Map(itemWithCard.transactions.map((tx) => [tx.id, tx.type]));
  const transactions = await buildClient(fixtures).listTransactions(cardAccountId, WHOLE_YEAR);
  return transactions.filter(
    (transaction) => typeById.get(transaction.pluggyTransactionId) === type,
  );
}

describe('PluggyClient.getItem', () => {
  it('should_return_ok_connection_when_item_is_updated', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const overview = await client.getItem('item-1');
    // Assert
    expect(overview.connection.status).toBe('ok');
  });

  it('should_report_complete_investments_collection_when_item_is_updated_with_success', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const overview = await client.getItem('item-1');
    // Assert
    expect(overview.investmentsCollection).toBe('complete');
  });

  it('should_report_incomplete_investments_collection_when_partial_success_missed_investments', async () => {
    // Arrange
    const fixtures = loadPluggyFixtures();
    Object.assign(fixtureAt(fixtures, 0).item, {
      executionStatus: 'PARTIAL_SUCCESS',
      statusDetail: { investments: { isUpdated: false, lastUpdatedAt: null } },
    });
    // Act
    const overview = await buildClient(fixtures).getItem('item-1');
    // Assert
    expect(overview.investmentsCollection).toBe('incomplete');
  });

  it('should_hide_the_connector_logo_when_connector_is_meu_pluggy', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const overview = await client.getItem('item-1');
    // Assert
    expect(overview.institutionLogoUrl).toBeNull();
  });
});

describe('PluggyClient.listAccounts', () => {
  it('should_take_the_institution_name_from_the_bank_account_when_connector_is_meu_pluggy', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const accountList = await client.listAccounts('item-2');
    // Assert
    expect(accountList.institutionName).toBe('Banco B');
  });

  it('should_trim_card_names_when_pluggy_sends_trailing_spaces', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const accountList = await client.listAccounts('item-2');
    // Assert
    expect(accountList.accounts.map((account) => account.name)).toEqual([
      'Banco B',
      'CARTAO ACC-3',
    ]);
  });

  it('should_map_card_accounts_to_credit_card_when_pluggy_type_is_credit', async () => {
    // Arrange
    const client = buildClient();
    // Act
    const accountList = await client.listAccounts('item-2');
    // Assert
    expect(accountList.accounts.map((account) => account.type)).toEqual([
      'checking',
      'credit_card',
    ]);
  });
});

describe('PluggyClient.listTransactions', () => {
  it('should_store_card_purchases_as_negative_when_pluggy_sends_them_positive', async () => {
    // Arrange & Act
    const purchases = await cardTransactions('DEBIT');
    // Assert
    expect({
      hasPurchases: purchases.length > 0,
      areAllNegative: purchases.every((purchase) => purchase.amountCents < 0),
    }).toEqual({ hasPurchases: true, areAllNegative: true });
  });

  it('should_store_card_refunds_as_positive_when_pluggy_sends_them_negative', async () => {
    // Arrange & Act
    const refunds = await cardTransactions('CREDIT');
    // Assert
    expect({
      hasRefunds: refunds.length > 0,
      areAllPositive: refunds.every((refund) => refund.amountCents > 0),
    }).toEqual({ hasRefunds: true, areAllPositive: true });
  });

  it('should_normalize_every_description_when_transactions_are_listed', async () => {
    // Arrange
    const fixtures = loadPluggyFixtures();
    const checkingAccountId = firstTransactionOf(fixtureAt(fixtures, 0)).accountId;
    const notNormalized = /[a-zà-ú]|^\s|\s$|\s{2}/;
    // Act
    const transactions = await buildClient(fixtures).listTransactions(
      checkingAccountId,
      WHOLE_YEAR,
    );
    // Assert
    expect(transactions.some((tx) => notNormalized.test(tx.descriptionNormalized))).toBe(false);
  });

  it('should_fail_with_field_path_only_when_a_transaction_has_no_amount', async () => {
    // Arrange
    const fixtures = loadPluggyFixtures();
    const firstItem = fixtureAt(fixtures, 0);
    const { amount: _amount, ...withoutAmount } = firstTransactionOf(firstItem);
    firstItem.transactions = [withoutAmount, ...firstItem.transactions.slice(1)];
    // Act
    const call = buildClient(fixtures).listTransactions(withoutAmount.accountId, WHOLE_YEAR);
    // Assert
    await expect(call).rejects.toThrow(new PluggyResponseError('transações', ['amount']).message);
  });
});

describe('PluggyClient.listTransactions purchase date', () => {
  // A primeira transação do cartão na fixture gravada, com os metadados trocados.
  async function purchaseDateWhen(creditCardMetadata: unknown) {
    const fixtures = loadPluggyFixtures();
    const target = firstTransactionOf(fixtureAt(fixtures, 1));
    target.creditCardMetadata = creditCardMetadata;
    const transactions = await buildClient(fixtures).listTransactions(target.accountId, WHOLE_YEAR);
    return transactions.find((tx) => tx.pluggyTransactionId === target.id)?.purchaseDate;
  }

  it.each([
    ['in_the_morning', { purchaseDate: '2026-09-01T11:45:55.000Z' }, '2026-09-01'],
    ['at_night_in_sao_paulo', { purchaseDate: '2026-12-18T01:30:00.000Z' }, '2026-12-17'],
    ['only_a_day', { purchaseDate: '2026-06-23T00:00:00.000Z' }, '2026-06-23'],
    ['given_as_a_date', { purchaseDate: new Date('2026-09-01T11:45:55.000Z') }, '2026-09-01'],
    ['missing', { installmentNumber: 1, totalInstallments: 3 }, null],
    ['null', { purchaseDate: null }, null],
    ['not_a_date', { purchaseDate: 'ontem' }, null],
    ['without_card_metadata', null, null],
  ])(
    'should_read_the_purchase_day_when_the_date_is_%s',
    async (_case, creditCardMetadata, expected) => {
      // Arrange & Act
      const purchaseDate = await purchaseDateWhen(creditCardMetadata);
      // Assert
      expect(purchaseDate).toBe(expected);
    },
  );
});

describe('PluggyClient.listInvestments', () => {
  it('should_return_every_investment_of_the_item_when_pluggy_has_them', async () => {
    // Arrange
    const fixtures = loadPluggyFixtures();
    const client = buildClient(fixtures);
    // Act
    const investments = await client.listInvestments('item-3');
    // Assert
    expect(investments).toHaveLength(fixtureAt(fixtures, 2).investments.length);
  });

  async function syncedInvestmentFrom(raw: Readonly<Record<string, unknown>>) {
    const fixtures = loadPluggyFixtures();
    fixtureAt(fixtures, 0).investments = [
      { id: 'inv-1', itemId: 'item-1', name: 'CDB', type: 'FIXED_INCOME', balance: 9900, ...raw },
    ];
    const [investment] = await buildClient(fixtures).listInvestments('item-1');
    return investment;
  }

  it.each(Object.entries(PLUGGY_INVESTMENT_SAMPLES))(
    'should_read_the_return_fields_and_keep_the_position_when_pluggy_sends_%s',
    async (_name, { raw, expected }) => {
      // Arrange / Act
      const investment = await syncedInvestmentFrom(raw);
      // Assert
      expect(investment).toMatchObject({ ...expected, balanceCents: 990000 });
    },
  );

  it('should_read_the_dates_when_the_sdk_sends_them_as_date_objects', async () => {
    // Arrange
    const raw = {
      purchaseDate: new Date('2026-02-20T03:00:00.000Z'),
      dueDate: new Date('2029-03-15T00:00:00.000Z'),
    };
    // Act
    const investment = await syncedInvestmentFrom(raw);
    // Assert
    expect(investment).toMatchObject({ purchaseDate: '2026-02-20', dueDate: '2029-03-15' });
  });

  it.each([
    ['a_price', 1.12, 1.12],
    ['a_share_price_with_eight_decimals', 3.14159265, 3.14159265],
    ['a_text', 'R$ 1,12', null],
    ['a_price_that_does_not_fit_the_column', 1e12, null],
    ['nothing', undefined, null],
  ])('should_read_the_unit_price_when_pluggy_sends_%s', async (_name, value, unitPrice) => {
    // Arrange / Act
    const investment = await syncedInvestmentFrom({ value });
    // Assert
    expect(investment?.unitPrice).toBe(unitPrice);
  });
});

describe('PluggyClient.listCreditCardBills', () => {
  const CARD_ACCOUNT_ID = 'acc-card';

  function clientWithBills(bills: PluggyBillFixture[]): PluggyClient {
    const fixtures = loadPluggyFixtures();
    fixtureAt(fixtures, 0).bills = bills;
    return buildClient(fixtures);
  }

  it('should_convert_bill_amounts_to_cents_when_pluggy_sends_reais', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      totalAmount: 1234.56,
    });
    // Act
    const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(synced).toMatchObject({ pluggyBillId: 'bill-1', totalCents: 123456 });
  });

  it('should_keep_the_calendar_day_when_pluggy_sends_the_due_date_at_midnight_utc', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      totalAmount: 100,
    });
    // Act
    const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(synced?.dueDate).toBe('2026-12-10');
  });

  it('should_keep_the_calendar_day_when_pluggy_sends_the_due_date_at_3am_utc', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      dueTime: '03:00:00',
      totalAmount: 100,
    });
    // Act
    const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(synced?.dueDate).toBe('2026-12-10');
  });

  it('should_sum_every_payment_when_the_bill_was_paid_in_parts', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      totalAmount: 1000,
      paidAmounts: [300.1, 199.9],
    });
    // Act
    const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(synced?.paidCents).toBe(50000);
  });

  it.each([
    { when: 'before_closing', paymentDate: '2026-11-10', closingDate: '2026-12-03', paidCents: 0 },
    { when: 'on_closing', paymentDate: '2026-12-03', closingDate: '2026-12-03', paidCents: 0 },
    {
      when: 'after_closing',
      paymentDate: '2026-12-04',
      closingDate: '2026-12-03',
      paidCents: 100000,
    },
    {
      when: 'without_payment_date',
      paymentDate: undefined,
      closingDate: '2026-12-03',
      paidCents: 100000,
    },
    {
      when: 'without_closing_date',
      paymentDate: '2026-11-10',
      closingDate: undefined,
      paidCents: 100000,
    },
  ])(
    'should_count_$paidCents_cents_when_the_payment_is_$when',
    async ({ paymentDate, closingDate, paidCents }) => {
      // Arrange
      const bill = buildBillFixture({
        id: 'bill-1',
        accountId: CARD_ACCOUNT_ID,
        dueDate: '2026-12-10',
        totalAmount: 1500,
        paidAmounts: [1000],
        paymentDate,
        closingDate,
      });
      // Act
      const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
      // Assert
      expect(synced?.paidCents).toBe(paidCents);
    },
  );

  it('should_return_zero_paid_when_the_bill_has_no_payments', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      totalAmount: 100,
    });
    // Act
    const [synced] = await clientWithBills([bill]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(synced?.paidCents).toBe(0);
  });

  it('should_return_no_bills_when_the_card_has_none', async () => {
    // Arrange
    const client = clientWithBills([]);
    // Act
    const bills = await client.listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    expect(bills).toEqual([]);
  });

  it('should_fail_with_field_path_only_when_a_bill_has_no_total', async () => {
    // Arrange
    const bill = buildBillFixture({
      id: 'bill-1',
      accountId: CARD_ACCOUNT_ID,
      dueDate: '2026-12-10',
      totalAmount: 100,
    });
    const { totalAmount: _totalAmount, ...withoutTotal } = bill;
    // Act
    const call = clientWithBills([withoutTotal]).listCreditCardBills(CARD_ACCOUNT_ID);
    // Assert
    await expect(call).rejects.toThrow(new PluggyResponseError('faturas', ['totalAmount']).message);
  });
});
