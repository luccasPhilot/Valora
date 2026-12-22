import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { creditCardBills, transactions } from '../../src/db/schema.js';
import { buildTestApp, type TestApp } from '../helpers/test-app.js';
import {
  insertAccountTransferCategory,
  insertAccountWith,
  insertCardPaymentCategory,
  insertCategoryOfKind,
  insertConnection,
  transactionValues,
} from './fixtures.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

// 05/11/2026, meio-dia em São Paulo.
const NOW = new Date('2026-11-05T15:00:00Z');

let testApp: TestApp;
let database: ReturnType<typeof connectTestDatabase>;
let now: Date;

beforeEach(async () => {
  now = NOW;
  database = connectTestDatabase();
  await truncateAllTables(database);
  testApp = buildTestApp(database, { now: () => now });
});

afterEach(async () => {
  await testApp.app.close();
});

async function getBills() {
  const response = await testApp.app.inject({ method: 'GET', url: '/api/v1/credit-card-bills' });
  return response.json();
}

async function insertCard(overrides: Parameters<typeof insertAccountWith>[1] = {}) {
  const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
  return insertAccountWith(database.db, {
    connectionId,
    type: 'credit_card',
    name: 'Cartão Visa',
    balanceCents: 0,
    ...overrides,
  });
}

async function insertBill(
  accountId: string,
  dueDate: string,
  overrides: Partial<typeof creditCardBills.$inferInsert> = {},
) {
  await database.db.insert(creditCardBills).values({
    accountId,
    pluggyBillId: `bill-${accountId}-${dueDate}`,
    dueDate,
    totalCents: 100000,
    ...overrides,
  });
}

// Fatura de 10/10 já vencida: o conector não informou pagamento nenhum.
async function insertUnreportedBill(accountId: string) {
  await insertBill(accountId, '2026-10-10', { closingDate: '2026-10-03' });
}

async function insertStatementEntry(
  accountId: string,
  overrides: Partial<typeof transactions.$inferInsert> = {},
) {
  const categoryId = await insertCardPaymentCategory(database.db);
  await database.db.insert(transactions).values(
    transactionValues(accountId, {
      date: '2026-10-10',
      amountCents: 100000,
      status: 'pending',
      categoryId,
      ...overrides,
    }),
  );
}

async function getCurrentBill(accountId: string) {
  const { items } = await getBills();
  return items.find((card: { accountId: string }) => card.accountId === accountId).currentBill;
}

describe('GET /api/v1/credit-card-bills paid on the card statement', () => {
  it('should_show_the_open_bill_when_the_latest_one_was_paid_only_on_the_statement', async () => {
    // Arrange
    const accountId = await insertCard({ balanceCents: 250000 });
    await insertUnreportedBill(accountId);
    await insertStatementEntry(accountId);
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({
      id: null,
      totalCents: 250000,
      dueDate: '2026-11-10',
      isEstimatedDueDate: true,
      status: 'open',
    });
  });

  it('should_keep_the_stored_paid_value_when_the_statement_pays_the_bill', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    await insertStatementEntry(accountId);
    // Act
    await getBills();
    // Assert
    const [stored] = await database.db.select().from(creditCardBills);
    expect(stored?.paidCents).toBe(0);
  });

  it('should_report_the_partial_value_when_the_statement_covers_part_of_the_bill', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    await insertStatementEntry(accountId, { amountCents: 30000 });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 30000, status: 'overdue' });
  });

  it('should_count_the_payment_when_it_was_entered_by_hand_on_the_card', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    await insertStatementEntry(accountId, { source: 'manual', status: 'posted' });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill.status).toBe('paid');
  });

  it('should_not_subtract_a_negative_entry_when_it_is_in_the_payment_category', async () => {
    // Arrange: só as entradas contam; uma saída na mesma categoria não abate o pagamento.
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    const categoryId = await insertCardPaymentCategory(database.db);
    const entry = { date: '2026-10-10', categoryId };
    await database.db
      .insert(transactions)
      .values([
        transactionValues(accountId, { ...entry, amountCents: 100000 }),
        transactionValues(accountId, { ...entry, amountCents: -100000 }),
      ]);
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill.status).toBe('paid');
  });

  it('should_keep_the_bill_overdue_when_the_card_entry_is_in_another_category', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    const refundCategoryId = await insertCategoryOfKind(database.db, 'income', 'Reembolsos');
    await insertStatementEntry(accountId, { categoryId: refundCategoryId });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill.status).toBe('overdue');
  });

  it('should_keep_the_bill_overdue_when_the_payment_is_on_another_card', async () => {
    // Arrange
    const accountId = await insertCard();
    const otherCardId = await insertCard({ name: 'Cartão Master' });
    await insertUnreportedBill(accountId);
    await insertStatementEntry(otherCardId);
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill.status).toBe('overdue');
  });

  it('should_pay_the_bill_when_the_card_entry_came_as_an_account_transfer', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    const categoryId = await insertAccountTransferCategory(database.db);
    await insertStatementEntry(accountId, { categoryId });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill.status).toBe('paid');
  });
});

describe('GET /api/v1/credit-card-bills settled with a refund', () => {
  /** Fatura de 100000 fechada em 03/10 e vencida, com 95000 pagos no extrato em 10/10. */
  async function insertPartiallyPaidCard() {
    const accountId = await insertCard();
    await insertUnreportedBill(accountId);
    await insertStatementEntry(accountId, { amountCents: 95000 });
    return accountId;
  }

  async function insertRefund(
    accountId: string,
    overrides: Partial<typeof transactions.$inferInsert> = {},
  ) {
    await database.db
      .insert(transactions)
      .values(
        transactionValues(accountId, { date: '2026-10-05', amountCents: 5000, ...overrides }),
      );
  }

  it('should_pay_the_bill_when_the_refund_completes_the_payment', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await insertRefund(accountId, { categoryId });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    // Quitada e vencida, ela dá lugar à fatura montada pelo saldo do cartão (zero), sem id.
    expect(currentBill).toMatchObject({ id: null, status: 'paid' });
  });

  it.each([
    ['pending', { status: 'pending' }],
    ['entered_by_hand', { source: 'manual' }],
  ] as const)('should_pay_the_bill_when_the_refund_is_%s', async (_case, overrides) => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await insertRefund(accountId, { categoryId, ...overrides });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ id: null, status: 'paid' });
  });

  it('should_keep_the_stored_paid_value_when_the_refund_settles_the_bill', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await insertRefund(accountId, { categoryId });
    // Act
    await getBills();
    // Assert
    const [bill] = await database.db.select().from(creditCardBills);
    expect(bill?.paidCents).toBe(0);
  });

  it('should_keep_the_bill_overdue_when_the_refund_does_not_complete_the_total', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await insertRefund(accountId, { categoryId, amountCents: 3000 });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 95000, status: 'overdue' });
  });

  it('should_keep_the_bill_overdue_when_the_entry_has_no_category', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    await insertRefund(accountId, { categoryId: null });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 95000, status: 'overdue' });
  });

  it('should_keep_the_bill_overdue_when_the_entry_is_income', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const categoryId = await insertCategoryOfKind(database.db, 'income', 'Reembolsos');
    await insertRefund(accountId, { categoryId });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 95000, status: 'overdue' });
  });

  it('should_keep_the_bill_overdue_when_the_refund_is_on_another_card', async () => {
    // Arrange
    const accountId = await insertPartiallyPaidCard();
    const otherCardId = await insertCard({ name: 'Cartão Master' });
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await insertRefund(otherCardId, { categoryId });
    // Act
    const currentBill = await getCurrentBill(accountId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 95000, status: 'overdue' });
  });
});

describe('GET /api/v1/credit-card-bills paid from the bank account', () => {
  async function insertBankWithCard() {
    const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
    const cardId = await insertAccountWith(database.db, {
      connectionId,
      type: 'credit_card',
      name: 'Cartão Visa',
      balanceCents: 0,
    });
    const checkingId = await insertAccountWith(database.db, { connectionId, type: 'checking' });
    await insertUnreportedBill(cardId);
    return { connectionId, cardId, checkingId };
  }

  it('should_pay_the_bill_when_the_same_bank_debited_the_exact_total', async () => {
    // Arrange
    const { cardId, checkingId } = await insertBankWithCard();
    await insertStatementEntry(checkingId, { amountCents: -100000, status: 'posted' });
    // Act
    const currentBill = await getCurrentBill(cardId);
    // Assert
    expect(currentBill).toMatchObject({ id: null, status: 'paid' });
  });

  it('should_keep_the_bill_overdue_when_the_debit_has_another_amount', async () => {
    // Arrange
    const { cardId, checkingId } = await insertBankWithCard();
    await insertStatementEntry(checkingId, { amountCents: -99999 });
    // Act
    const currentBill = await getCurrentBill(cardId);
    // Assert
    expect(currentBill).toMatchObject({ paidCents: 0, status: 'overdue' });
  });

  it('should_keep_the_bill_overdue_when_the_debit_is_in_another_category', async () => {
    // Arrange
    const { cardId, checkingId } = await insertBankWithCard();
    const categoryId = await insertAccountTransferCategory(database.db);
    await insertStatementEntry(checkingId, { amountCents: -100000, categoryId });
    // Act
    const currentBill = await getCurrentBill(cardId);
    // Assert
    expect(currentBill.status).toBe('overdue');
  });

  it('should_keep_the_bill_overdue_when_the_debit_is_in_another_bank', async () => {
    // Arrange
    const { cardId } = await insertBankWithCard();
    const connectionId = await insertConnection(database.db, { institutionName: 'Banco B' });
    const otherCheckingId = await insertAccountWith(database.db, { connectionId });
    await insertStatementEntry(otherCheckingId, { amountCents: -100000 });
    // Act
    const currentBill = await getCurrentBill(cardId);
    // Assert
    expect(currentBill.status).toBe('overdue');
  });

  it('should_keep_both_bills_overdue_when_one_debit_fits_two_cards_of_the_bank', async () => {
    // Arrange
    const { connectionId, cardId, checkingId } = await insertBankWithCard();
    const otherCardId = await insertAccountWith(database.db, {
      connectionId,
      type: 'credit_card',
      name: 'Cartão Master',
    });
    await insertUnreportedBill(otherCardId);
    await insertStatementEntry(checkingId, { amountCents: -100000 });
    // Act
    const bills = [await getCurrentBill(cardId), await getCurrentBill(otherCardId)];
    // Assert
    expect(bills.map((bill) => bill.status)).toEqual(['overdue', 'overdue']);
  });

  it('should_keep_the_bill_overdue_when_the_debit_also_fits_a_hidden_card_of_the_bank', async () => {
    // Arrange
    const { connectionId, cardId, checkingId } = await insertBankWithCard();
    const hiddenCardId = await insertAccountWith(database.db, {
      connectionId,
      type: 'credit_card',
      name: 'Cartão Master',
      isHidden: true,
    });
    await insertUnreportedBill(hiddenCardId);
    await insertStatementEntry(checkingId, { amountCents: -100000 });
    // Act
    const currentBill = await getCurrentBill(cardId);
    // Assert
    expect(currentBill.status).toBe('overdue');
  });
});

describe('GET /api/v1/credit-card-bills', () => {
  it('should_return_current_and_upcoming_bills_when_the_card_has_three_bills', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertBill(accountId, '2026-11-10');
    await insertBill(accountId, '2026-12-10');
    await insertBill(accountId, '2027-01-10');
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect({
      current: card.currentBill.dueDate,
      upcoming: card.upcomingBills.map((bill: { dueDate: string }) => bill.dueDate),
    }).toEqual({ current: '2026-11-10', upcoming: ['2026-12-10', '2027-01-10'] });
  });

  it('should_skip_the_bill_due_today_when_it_is_already_paid', async () => {
    // Arrange
    const accountId = await insertCard();
    await insertBill(accountId, '2026-11-05', { paidCents: 100000 });
    await insertBill(accountId, '2026-12-10');
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill.dueDate).toBe('2026-12-10');
  });

  it('should_build_the_current_bill_from_the_balance_when_every_closed_bill_is_paid', async () => {
    // Arrange: o Pluggy só devolve faturas fechadas; a aberta sai do saldo da conta.
    const accountId = await insertCard({ balanceCents: 250000 });
    await insertBill(accountId, '2026-09-10', { paidCents: 100000 });
    await insertBill(accountId, '2026-10-10', { paidCents: 100000 });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card).toMatchObject({
      currentBill: {
        id: null,
        totalCents: 250000,
        dueDate: '2026-11-10',
        isEstimatedDueDate: true,
        status: 'open',
      },
      upcomingBills: [],
    });
  });

  it('should_show_the_latest_bill_as_overdue_when_it_was_never_paid', async () => {
    // Arrange
    const accountId = await insertCard({ balanceCents: 250000 });
    await insertBill(accountId, '2026-10-10');
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill).toMatchObject({ dueDate: '2026-10-10', status: 'overdue' });
  });

  it('should_not_list_the_card_when_it_is_hidden', async () => {
    // Arrange
    await insertCard({ isHidden: true });
    // Act
    const body = await getBills();
    // Assert
    expect(body.items).toEqual([]);
  });

  it('should_use_the_account_due_date_when_the_card_has_no_bills_and_the_date_is_in_the_future', async () => {
    // Arrange
    await insertCard({
      balanceCents: 250000,
      raw: { creditData: { balanceDueDate: '2026-11-15' } },
    });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card).toMatchObject({
      currentBill: { totalCents: 250000, dueDate: '2026-11-15', isEstimatedDueDate: false },
      upcomingBills: [],
    });
  });

  it('should_estimate_the_due_date_when_the_account_due_date_is_stale', async () => {
    // Arrange
    await insertCard({
      balanceCents: 250000,
      raw: { creditData: { balanceDueDate: '2026-10-10T03:00:00.000Z' } },
    });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill).toMatchObject({ dueDate: '2026-11-10', isEstimatedDueDate: true });
  });

  it('should_return_a_null_due_date_when_the_bank_gave_none', async () => {
    // Arrange
    await insertCard({ balanceCents: 85973, raw: { creditData: { balanceDueDate: null } } });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill).toMatchObject({ totalCents: 85973, dueDate: null });
  });

  it('should_return_a_zero_bill_without_due_date_when_the_balance_is_zero', async () => {
    // Arrange
    await insertCard({ balanceCents: 0 });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill).toMatchObject({ totalCents: 0, dueDate: null, status: 'paid' });
  });

  it('should_not_expose_the_raw_payload_when_listing_bills', async () => {
    // Arrange
    const accountId = await insertCard({ raw: { creditData: { balanceDueDate: null } } });
    await insertBill(accountId, '2026-11-10', { raw: { secret: 'x' } });
    // Act
    const body = await getBills();
    // Assert
    expect(JSON.stringify(body)).not.toContain('raw');
  });
});

describe('GET /api/v1/credit-card-bills future installments', () => {
  // O cartão fecha no dia 11 e vence no dia 18. A de novembro está paga: a atual é a de dezembro.
  async function insertCardClosingOnThe11th() {
    now = new Date('2026-11-20T15:00:00Z');
    const accountId = await insertCard();
    await insertBill(accountId, '2026-11-18', { closingDate: '2026-11-11', paidCents: 100000 });
    return accountId;
  }

  async function getCardWith(
    ...installments: readonly Partial<typeof transactions.$inferInsert>[]
  ) {
    const accountId = await insertCardClosingOnThe11th();
    await database.db.insert(transactions).values(
      installments.map((overrides) =>
        transactionValues(accountId, {
          date: '2026-11-15',
          purchaseDate: '2026-11-15',
          description: 'Loja X',
          descriptionNormalized: 'LOJA X',
          amountCents: -10000,
          installmentNumber: 1,
          installmentTotal: 3,
          ...overrides,
        }),
      ),
    );
    const [card] = (await getBills()).items;
    return card;
  }

  it('should_use_the_month_of_the_bill_when_the_purchase_is_after_the_closing', async () => {
    // Arrange & Act
    const card = await getCardWith({});
    // Assert
    expect(card).toMatchObject({
      currentBillInstallments: { month: '2026-12-01', totalCents: 10000 },
      futureInstallments: [
        { month: '2027-01-01', totalCents: 10000, isEstimated: true },
        { month: '2027-02-01', totalCents: 10000, isEstimated: true },
      ],
    });
  });

  it('should_project_the_last_amount_when_the_cents_differ_in_one_purchase', async () => {
    // Arrange
    const purchase = { purchaseDate: '2026-10-15' };
    // Act
    const { futureInstallments } = await getCardWith(
      { ...purchase, date: '2026-10-15', amountCents: -6000 },
      { ...purchase, date: '2026-11-15', amountCents: -5998, installmentNumber: 2 },
    );
    // Assert
    expect(futureInstallments).toEqual([
      { month: '2027-01-01', totalCents: 5998, isEstimated: true },
    ]);
  });

  it('should_project_both_purchases_when_equal_ones_were_made_on_different_days', async () => {
    // Arrange & Act
    const { futureInstallments } = await getCardWith(
      { date: '2026-11-15', purchaseDate: '2026-11-15', amountCents: -5000 },
      { date: '2026-11-20', purchaseDate: '2026-11-20', amountCents: -5000 },
    );
    // Assert
    expect(futureInstallments[0]).toEqual({
      month: '2027-01-01',
      totalCents: 10000,
      isEstimated: true,
    });
  });

  it('should_keep_the_last_installment_in_the_current_bill_when_there_is_none_after_it', async () => {
    // Arrange & Act
    const card = await getCardWith({ installmentNumber: 3 });
    // Assert
    expect(card).toMatchObject({
      currentBillInstallments: { month: '2026-12-01', totalCents: 10000 },
      futureInstallments: [],
    });
  });

  it.each([
    ['paid_upfront', { installmentNumber: null, installmentTotal: null }],
    ['a_single_installment', { installmentTotal: 1 }],
    ['a_refund', { amountCents: 10000 }],
  ])('should_have_no_installments_when_the_transaction_is_%s', async (_case, overrides) => {
    // Arrange & Act
    const card = await getCardWith(overrides);
    // Assert
    expect(card).toMatchObject({ currentBillInstallments: null, futureInstallments: [] });
  });
});

describe('GET /api/v1/credit-card-bills open bill', () => {
  // O caso real: o cartão fecha no dia 11 e vence no dia 18, e a compra de 17/12 tem 3 x 13068.
  const DECEMBER = {
    dueDate: '2026-12-18',
    closingDate: '2026-12-11',
    totalCents: 11385,
    paidCents: 11385,
  };
  const UNPAID_DECEMBER = { ...DECEMBER, paidCents: 0 };
  const JANUARY = { dueDate: '2027-01-18', closingDate: '2027-01-11', totalCents: 13068 };
  const PAID_JANUARY = { ...JANUARY, paidCents: 13068 };
  const FEBRUARY = { dueDate: '2027-02-18', closingDate: '2027-02-11', totalCents: 13068 };
  const FIRST_INSTALLMENT = {
    date: '2026-12-17',
    purchaseDate: '2026-12-17',
    descriptionNormalized: 'LOJA X',
    amountCents: -13068,
    installmentNumber: 1,
    installmentTotal: 3,
  };
  const SECOND_INSTALLMENT = { ...FIRST_INSTALLMENT, date: '2027-01-17', installmentNumber: 2 };

  interface CardSituation {
    /** Data de hoje em São Paulo. */
    readonly today: string;
    /** O limite usado. */
    readonly balanceCents: number;
    readonly bills: readonly (Partial<typeof creditCardBills.$inferInsert> & {
      readonly dueDate: string;
    })[];
    readonly installments: readonly Partial<typeof transactions.$inferInsert>[];
  }

  async function insertCardIn(
    situation: CardSituation,
    overrides: Parameters<typeof insertCard>[0] = {},
  ) {
    now = new Date(`${situation.today}T15:00:00Z`);
    const cardId = await insertCard({ balanceCents: situation.balanceCents, ...overrides });
    await Promise.all(situation.bills.map((bill) => insertBill(cardId, bill.dueDate, bill)));
    await database.db
      .insert(transactions)
      .values(situation.installments.map((charge) => transactionValues(cardId, charge)));
    return cardId;
  }

  it.each([
    {
      moment: 'the_purchase_was_just_made',
      situation: {
        today: '2026-12-22',
        balanceCents: 39204,
        bills: [DECEMBER],
        installments: [FIRST_INSTALLMENT],
      },
      dueDate: '2027-01-18',
      laterMonths: ['2027-02-01', '2027-03-01'],
    },
    {
      moment: 'the_bank_has_not_sent_the_closed_bill_yet',
      situation: {
        today: '2027-01-14',
        balanceCents: 39204,
        bills: [DECEMBER],
        installments: [FIRST_INSTALLMENT],
      },
      dueDate: '2027-01-18',
      laterMonths: ['2027-02-01', '2027-03-01'],
    },
    {
      moment: 'the_closed_bill_is_pending',
      situation: {
        today: '2027-01-15',
        balanceCents: 39204,
        bills: [DECEMBER, JANUARY],
        installments: [FIRST_INSTALLMENT],
      },
      dueDate: '2027-01-18',
      laterMonths: ['2027-02-01', '2027-03-01'],
    },
    {
      moment: 'the_next_installment_was_not_posted_yet',
      situation: {
        today: '2027-01-19',
        balanceCents: 26136,
        bills: [DECEMBER, PAID_JANUARY],
        installments: [FIRST_INSTALLMENT],
      },
      dueDate: '2027-02-18',
      laterMonths: ['2027-03-01'],
    },
    {
      moment: 'the_next_installment_was_posted',
      situation: {
        today: '2027-01-21',
        balanceCents: 26136,
        bills: [DECEMBER, PAID_JANUARY],
        installments: [FIRST_INSTALLMENT, SECOND_INSTALLMENT],
      },
      dueDate: '2027-02-18',
      laterMonths: ['2027-03-01'],
    },
  ])(
    'should_charge_one_installment_per_bill_when_$moment',
    async ({ situation, dueDate, laterMonths }) => {
      // Arrange
      await insertCardIn(situation);
      // Act
      const [card] = (await getBills()).items;
      // Assert
      expect(card).toMatchObject({
        currentBill: { totalCents: 13068, dueDate },
        currentBillInstallments: { month: `${dueDate.slice(0, 7)}-01`, totalCents: 13068 },
        futureInstallments: laterMonths.map((month) => ({ month, totalCents: 13068 })),
      });
    },
  );

  it('should_leave_out_every_later_installment_when_the_purchase_has_more_than_twelve', async () => {
    // Arrange
    await insertCardIn({
      today: '2026-12-22',
      balanceCents: 240000,
      bills: [DECEMBER],
      installments: [{ ...FIRST_INSTALLMENT, amountCents: -10000, installmentTotal: 24 }],
    });
    // Act
    const [card] = (await getBills()).items;
    // Assert: a lista vai só até novembro de 2027, mas o desconto usa as 23 parcelas.
    expect([card.currentBill.totalCents, card.futureInstallments.length]).toEqual([10000, 10]);
  });

  it('should_keep_the_whole_balance_when_it_is_smaller_than_the_later_installments', async () => {
    // Arrange
    await insertCardIn({
      today: '2026-12-22',
      balanceCents: 10000,
      bills: [DECEMBER],
      installments: [FIRST_INSTALLMENT],
    });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card.currentBill.totalCents).toBe(10000);
  });

  it.each([
    ['pending', '2026-12-18'],
    ['overdue', '2026-12-22'],
  ])(
    'should_list_every_installment_as_future_when_the_closed_bill_before_them_is_%s',
    async (_case, today) => {
      // Arrange
      await insertCardIn({
        today,
        balanceCents: 50589,
        bills: [UNPAID_DECEMBER],
        installments: [FIRST_INSTALLMENT],
      });
      // Act
      const [card] = (await getBills()).items;
      // Assert
      expect(card).toMatchObject({
        currentBill: { totalCents: 11385, dueDate: '2026-12-18' },
        currentBillInstallments: null,
        futureInstallments: ['2027-01-01', '2027-02-01', '2027-03-01'].map((month) => ({ month })),
      });
    },
  );

  it('should_not_repeat_an_installment_in_the_future_when_its_bill_is_an_upcoming_one', async () => {
    // Arrange
    await insertCardIn({
      today: '2027-01-15',
      balanceCents: 39204,
      bills: [DECEMBER, JANUARY, FEBRUARY],
      installments: [FIRST_INSTALLMENT],
    });
    // Act
    const [card] = (await getBills()).items;
    // Assert
    expect(card).toMatchObject({
      upcomingBills: [{ dueDate: '2027-02-18' }],
      futureInstallments: [{ month: '2027-03-01', totalCents: 13068 }],
    });
  });

  describe('when the account paid the last bill', () => {
    async function insertCardPaidByTheAccount(balanceCents: number) {
      const connectionId = await insertConnection(database.db, { institutionName: 'Banco A' });
      const situation = {
        today: '2026-12-19',
        balanceCents,
        bills: [UNPAID_DECEMBER],
        installments: [FIRST_INSTALLMENT],
      };
      const cardId = await insertCardIn(situation, { connectionId });
      const checkingId = await insertAccountWith(database.db, { connectionId, type: 'checking' });
      const categoryId = await insertCardPaymentCategory(database.db);
      const payment = { date: '2026-12-18', categoryId };
      await database.db
        .insert(transactions)
        .values(transactionValues(checkingId, { ...payment, amountCents: -11385 }));
      return { cardId, payment };
    }

    it('should_leave_the_paid_bill_out_when_the_card_statement_does_not_show_the_payment', async () => {
      // Arrange: 11385 da fatura de dezembro e 39204 da compra.
      await insertCardPaidByTheAccount(50589);
      // Act
      const [card] = (await getBills()).items;
      // Assert
      expect(card.currentBill).toMatchObject({ totalCents: 13068, dueDate: '2027-01-18' });
    });

    it('should_not_discount_the_paid_bill_again_when_the_card_statement_shows_the_payment', async () => {
      // Arrange
      const { cardId, payment } = await insertCardPaidByTheAccount(39204);
      await database.db
        .insert(transactions)
        .values(transactionValues(cardId, { ...payment, amountCents: 11385 }));
      // Act
      const [card] = (await getBills()).items;
      // Assert
      expect(card.currentBill).toMatchObject({ totalCents: 13068, dueDate: '2027-01-18' });
    });
  });
});
