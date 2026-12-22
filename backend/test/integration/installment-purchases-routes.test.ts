import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { creditCardBills, transactions } from '../../src/db/schema.js';
import { buildTestApp, type TestApp } from '../helpers/test-app.js';
import {
  archiveConnection,
  insertAccountWith,
  insertCardPaymentCategory,
  insertCategoryOfKind,
  insertConnection,
  transactionValues,
} from './fixtures.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

// 21/12/2026, meio-dia em São Paulo.
const NOW = new Date('2026-12-21T15:00:00Z');
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

let testApp: TestApp;
let database: ReturnType<typeof connectTestDatabase>;

beforeEach(async () => {
  database = connectTestDatabase();
  await truncateAllTables(database);
  testApp = buildTestApp(database, { now: () => NOW });
});

afterEach(async () => {
  await testApp.app.close();
});

async function get(path: string) {
  const response = await testApp.app.inject({ method: 'GET', url: `/api/v1${path}` });
  return { status: response.statusCode, body: response.json() };
}

/** O GOLD: fecha no dia 11 e vence no dia 18, com a fatura de dezembro paga. */
async function insertGoldCard(overrides: Parameters<typeof insertAccountWith>[1] = {}) {
  const connectionId = await insertConnection(database.db, { institutionName: 'Inter' });
  const accountId = await insertAccountWith(database.db, {
    connectionId,
    type: 'credit_card',
    name: 'GOLD',
    numberLastDigits: '1967',
    creditLimitCents: 386000,
    ...overrides,
  });
  await database.db.insert(creditCardBills).values({
    accountId,
    pluggyBillId: `bill-${accountId}`,
    dueDate: '2026-12-18',
    closingDate: '2026-12-11',
    totalCents: 50000,
    paidCents: 50000,
  });
  return { accountId, connectionId };
}

async function insertInstallment(
  accountId: string,
  overrides: Partial<typeof transactions.$inferInsert> = {},
): Promise<string> {
  const [row] = await database.db
    .insert(transactions)
    .values(
      transactionValues(accountId, {
        date: '2026-12-17',
        purchaseDate: '2026-12-17',
        description: 'MC SURPREENDA',
        descriptionNormalized: 'MC SURPREENDA',
        amountCents: -13068,
        installmentNumber: 1,
        installmentTotal: 3,
        ...overrides,
      }),
    )
    .returning({ id: transactions.id });
  if (!row) throw new Error('Teste: a parcela não foi criada');
  return row.id;
}

/** Compra de 2 parcelas, as duas na fatura paga de dezembro. Devolve os ids na ordem das parcelas. */
async function insertFinishedPurchase(accountId: string) {
  const purchase = {
    description: 'LOJA QUITADA',
    descriptionNormalized: 'LOJA QUITADA',
    purchaseDate: '2026-10-20',
    installmentTotal: 2,
  };
  return [
    await insertInstallment(accountId, { ...purchase, date: '2026-10-20', installmentNumber: 1 }),
    await insertInstallment(accountId, { ...purchase, date: '2026-11-20', installmentNumber: 2 }),
  ];
}

describe('GET /api/v1/installment-purchases', () => {
  it('should_return_the_active_purchase_with_its_totals_when_no_filter_is_given', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const categoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    const id = await insertInstallment(accountId, { categoryId });
    await insertFinishedPurchase(accountId);
    // Act
    const { body } = await get('/installment-purchases');
    // Assert
    expect(body).toEqual({
      items: [
        {
          id,
          description: 'MC SURPREENDA',
          card: { id: accountId, name: 'GOLD', lastDigits: '1967', brandId: 'inter' },
          merchantBrandId: null,
          category: { id: categoryId, name: 'Compras', icon: 'wallet', kind: 'expense' },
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
        },
      ],
      pagination: { page: 1, limit: 30, total: 1 },
    });
  });

  it('should_return_only_the_finished_ones_when_the_status_is_finished', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    await insertInstallment(accountId);
    const [finishedId] = await insertFinishedPurchase(accountId);
    // Act
    const { body } = await get('/installment-purchases?status=finished');
    // Assert
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([finishedId]);
  });

  it('should_finish_the_purchase_when_a_refund_completed_the_payment_of_its_bill', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    await database.db.update(creditCardBills).set({ paidCents: 0 });
    const [finishedId] = await insertFinishedPurchase(accountId);
    const paymentCategoryId = await insertCardPaymentCategory(database.db);
    const refundCategoryId = await insertCategoryOfKind(database.db, 'expense', 'Compras');
    await database.db.insert(transactions).values([
      transactionValues(accountId, {
        date: '2026-12-13',
        amountCents: 2000,
        categoryId: refundCategoryId,
      }),
      transactionValues(accountId, {
        date: '2026-12-18',
        amountCents: 48000,
        categoryId: paymentCategoryId,
      }),
    ]);
    // Act
    const { body } = await get('/installment-purchases?status=finished');
    // Assert
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([finishedId]);
  });

  it('should_return_only_the_purchases_of_the_card_when_filtered_by_card', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const { accountId: otherCardId } = await insertGoldCard({ name: 'BLACK' });
    const id = await insertInstallment(accountId);
    await insertInstallment(otherCardId);
    // Act
    const { body } = await get(`/installment-purchases?accountId=${accountId}`);
    // Assert
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([id]);
  });

  it('should_leave_out_hidden_cards_archived_banks_and_manual_transactions', async () => {
    // Arrange
    const hidden = await insertGoldCard({ isHidden: true });
    const archived = await insertGoldCard();
    const visible = await insertGoldCard();
    await insertInstallment(hidden.accountId);
    await insertInstallment(archived.accountId);
    await insertInstallment(visible.accountId, { source: 'manual' });
    await archiveConnection(database.db, archived.connectionId, '2026-12-01T12:00:00Z');
    // Act
    const { body } = await get('/installment-purchases');
    // Assert
    expect(body.pagination.total).toBe(0);
  });

  it('should_never_expose_the_raw_payload', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    await insertInstallment(accountId, { raw: { secret: 'x' } });
    // Act
    const { body } = await get('/installment-purchases');
    // Assert
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it.each(['status=other', 'page=0', 'limit=101', 'accountId=abc', `accountId=${UNKNOWN_ID}`])(
    'should_answer_400_when_the_query_is_%s',
    async (query) => {
      // Arrange & Act
      const { status, body } = await get(`/installment-purchases?${query}`);
      // Assert
      expect([status, body.error.code]).toEqual([400, 'VALIDATION_ERROR']);
    },
  );

  it.each(['/installment-purchases', '/installment-purchases/summary'])(
    'should_answer_400_on_%s_when_the_account_is_not_a_card',
    async (path) => {
      // Arrange
      const checkingId = await insertAccountWith(database.db);
      // Act
      const { status, body } = await get(`${path}?accountId=${checkingId}`);
      // Assert
      expect([status, body.error.code]).toEqual([400, 'VALIDATION_ERROR']);
    },
  );
});

describe('GET /api/v1/installment-purchases/:id', () => {
  it('should_return_the_whole_purchase_when_asked_by_the_second_installment', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const [firstId, secondId] = await insertFinishedPurchase(accountId);
    // Act
    const { body } = await get(`/installment-purchases/${String(secondId)}`);
    // Assert
    const received = { amountCents: 13068, status: 'received', isPaid: true, isEstimated: false };
    expect(body).toMatchObject({
      id: firstId,
      installments: [
        {
          ...received,
          number: 1,
          billMonth: '2026-12-01',
          date: '2026-10-20',
          transactionId: firstId,
        },
        {
          ...received,
          number: 2,
          billMonth: '2026-12-01',
          date: '2026-11-20',
          transactionId: secondId,
        },
      ],
    });
  });

  it('should_answer_404_when_the_transaction_has_no_installments', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const id = await insertInstallment(accountId, {
      installmentNumber: null,
      installmentTotal: null,
    });
    // Act
    const { status, body } = await get(`/installment-purchases/${id}`);
    // Assert
    expect([status, body.error.code]).toEqual([404, 'NOT_FOUND']);
  });

  it('should_answer_400_when_the_id_is_not_a_uuid', async () => {
    // Arrange & Act
    const { status } = await get('/installment-purchases/abc');
    // Assert
    expect(status).toBe(400);
  });
});

describe('GET /api/v1/installment-purchases/summary', () => {
  it('should_return_the_commitment_when_the_december_purchase_is_the_only_active_one', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    await insertInstallment(accountId);
    // Act
    const { body } = await get('/installment-purchases/summary');
    // Assert
    expect(body).toEqual({
      months: [
        { month: '2027-01-01', totalCents: 13068 },
        { month: '2027-02-01', totalCents: 13068 },
        { month: '2027-03-01', totalCents: 13068 },
      ],
      remainingCents: 39204,
      activeCount: 1,
      lastMonth: '2027-03-01',
      cards: [
        {
          id: accountId,
          name: 'GOLD',
          lastDigits: '1967',
          brandId: 'inter',
          remainingCents: 39204,
          creditLimitCents: 386000,
          limitPercent: 10.2,
        },
      ],
    });
  });

  it('should_be_empty_when_there_are_no_purchases', async () => {
    // Arrange & Act
    const { body } = await get('/installment-purchases/summary');
    // Assert
    expect(body).toEqual({
      months: [],
      remainingCents: 0,
      activeCount: 0,
      lastMonth: null,
      cards: [],
    });
  });
});

describe('installmentPurchaseId in /api/v1/transactions', () => {
  it('should_point_to_the_purchase_only_in_its_installments', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const [firstId, secondId] = await insertFinishedPurchase(accountId);
    const refundId = await insertInstallment(accountId, { amountCents: 13068 });
    const upfrontId = await insertInstallment(accountId, {
      installmentNumber: null,
      installmentTotal: null,
    });
    // Act
    const { body } = await get('/transactions?from=2026-10-01&to=2026-12-31');
    // Assert
    const purchaseIds = Object.fromEntries(
      body.items.map((item: { id: string; installmentPurchaseId: string | null }) => [
        item.id,
        item.installmentPurchaseId,
      ]),
    );
    expect(purchaseIds).toEqual({
      [String(firstId)]: firstId,
      [String(secondId)]: firstId,
      [refundId]: null,
      [upfrontId]: null,
    });
  });

  it('should_point_to_the_purchase_when_one_transaction_is_read', async () => {
    // Arrange
    const { accountId } = await insertGoldCard();
    const [firstId, secondId] = await insertFinishedPurchase(accountId);
    // Act
    const { body } = await get(`/transactions/${String(secondId)}`);
    // Assert
    expect(body.installmentPurchaseId).toBe(firstId);
  });
});
