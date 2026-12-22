import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { accounts, balanceSnapshots, connections, transactions } from '../../src/db/schema.js';
import { ConnectionsRepository } from '../../src/modules/connections/connections.repository.js';
import { SyncRunsRepository } from '../../src/modules/sync/sync-runs.repository.js';
import { subtractDays, todayInSaoPaulo } from '../../src/shared/dates.js';
import { TEST_CONFIG } from '../helpers/test-app.js';
import { insertAccountWith, insertCategory, transactionValues } from './fixtures.js';
import {
  buildSyncHarness,
  connectionOf,
  countRows,
  findTransaction,
  fixtureOf,
  newestTransaction,
  runSync,
  startRun,
  type SyncHarness,
  totalFixtureCounts,
  withoutTransaction,
} from './sync-harness.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

let harness: SyncHarness;

const MS_PER_DAY = 86_400_000;

/** O nome do banco vem da primeira conta `BANK` do item, como no Meu Pluggy. */
function renameBankAccount(itemId: string, name: string): void {
  const bankAccount = fixtureOf(harness.fixtures, itemId).accounts.find(
    (account) => account.type === 'BANK',
  );
  if (!bankAccount) throw new Error(`Teste: item ${itemId} não tem conta BANK nas fixtures`);
  bankAccount.name = name;
}

/** Os cartões do item: no Meu Pluggy, o nome do cartão é o do produto. */
function renameCreditCard(itemId: string, name: string): string {
  const creditCard = fixtureOf(harness.fixtures, itemId).accounts.find(
    (account) => account.type === 'CREDIT',
  );
  if (!creditCard) throw new Error(`Teste: item ${itemId} não tem cartão nas fixtures`);
  creditCard.name = name;
  creditCard.marketingName = null;
  return creditCard.id;
}

function bankAccountIdOf(itemId: string): string {
  const bankAccount = fixtureOf(harness.fixtures, itemId).accounts.find(
    (account) => account.type === 'BANK',
  );
  if (!bankAccount) throw new Error(`Teste: item ${itemId} não tem conta BANK nas fixtures`);
  return bankAccount.id;
}

async function savedAccountOf(pluggyAccountId: string) {
  const [row] = await harness.database.db
    .select()
    .from(accounts)
    .where(eq(accounts.pluggyAccountId, pluggyAccountId));
  if (!row) throw new Error(`Teste: conta ${pluggyAccountId} do Pluggy não foi gravada`);
  return row;
}

function addDaysTo(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * MS_PER_DAY);
}

beforeEach(async () => {
  const database = connectTestDatabase();
  await truncateAllTables(database);
  harness = buildSyncHarness({ database });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await harness.app.close();
});

describe('data da compra das parcelas', () => {
  const PURCHASE_DATE = '2026-09-01T11:45:55.000Z';

  function targetInstallment() {
    return newestTransaction(fixtureOf(harness.fixtures, 'item-2'), 'POSTED');
  }

  it('should_keep_one_row_with_the_purchase_date_when_syncing_twice', async () => {
    // Arrange
    const target = targetInstallment();
    target.creditCardMetadata = {
      installmentNumber: 2,
      totalInstallments: 3,
      purchaseDate: PURCHASE_DATE,
    };
    // Act
    await runSync(harness.syncService);
    await runSync(harness.syncService);
    // Assert
    const saved = await harness.database.db
      .select({ purchaseDate: transactions.purchaseDate })
      .from(transactions)
      .where(eq(transactions.pluggyTransactionId, target.id));
    expect(saved).toEqual([{ purchaseDate: '2026-09-01' }]);
  });

  it('should_fill_the_purchase_date_when_it_arrives_in_a_later_sync', async () => {
    // Arrange
    const target = targetInstallment();
    target.creditCardMetadata = { installmentNumber: 2, totalInstallments: 3 };
    await runSync(harness.syncService);
    target.creditCardMetadata = {
      installmentNumber: 2,
      totalInstallments: 3,
      purchaseDate: PURCHASE_DATE,
    };
    // Act
    await runSync(harness.syncService);
    // Assert
    const saved = await findTransaction(harness.database, target.id);
    expect(saved?.purchaseDate).toBe('2026-09-01');
  });
});

describe('primeira sincronização', () => {
  it('should_save_accounts_snapshots_transactions_and_investments_when_syncing_for_the_first_time', async () => {
    // Arrange
    const expected = totalFixtureCounts(harness.fixtures);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await countRows(harness.database)).toEqual({
      connections: 3,
      accounts: expected.accounts,
      balanceSnapshots: expected.accounts,
      transactions: expected.transactions,
      investments: expected.investments,
      investmentSnapshots: expected.investments,
    });
  });

  it('should_finish_as_success_with_counts_when_every_bank_syncs', async () => {
    // Arrange
    const expected = totalFixtureCounts(harness.fixtures);
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    expect(run).toMatchObject({
      status: 'success',
      trigger: 'manual',
      errorMessage: null,
      stats: {
        accounts: expected.accounts,
        transactionsInserted: expected.transactions,
        transactionsUpdated: 0,
        transactionsRemoved: 0,
        investments: expected.investments,
      },
    });
  });

  it('should_fetch_365_days_of_transactions_when_the_bank_was_never_synced', async () => {
    // Arrange
    const today = todayInSaoPaulo(harness.clock.now);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(new Set(harness.sdk.requestedWindows.map((window) => window.from))).toEqual(
      new Set([subtractDays(today, 365)]),
    );
  });

  it('should_name_each_connection_after_its_bank_account_when_connector_is_meu_pluggy', async () => {
    // Arrange & Act
    await runSync(harness.syncService);
    // Assert
    const connection = await connectionOf(harness.database, 'item-2');
    expect(connection).toMatchObject({
      institutionName: 'Banco B',
      institutionLogoUrl: null,
      status: 'ok',
    });
  });

  it('should_save_pluggy_short_name_when_bank_account_name_is_in_brand_catalog', async () => {
    // Arrange
    renameBankAccount('item-1', 'Banco Santander Pessoa Física');
    renameBankAccount('item-2', 'PICPAY INSTITUIÇÃO DE PAGAMENTO S.A');
    renameBankAccount('item-3', 'BANCO INTER');
    // Act
    await runSync(harness.syncService);
    // Assert
    const names = await Promise.all(
      ['item-1', 'item-2', 'item-3'].map(
        async (itemId) => (await connectionOf(harness.database, itemId)).institutionName,
      ),
    );
    expect(names).toEqual(['Santander', 'PicPay', 'Inter']);
  });

  it('should_keep_trimmed_account_name_when_bank_is_not_in_brand_catalog', async () => {
    // Arrange
    renameBankAccount('item-2', ' Cooperativa Exemplo ');
    // Act
    await runSync(harness.syncService);
    // Assert
    const connection = await connectionOf(harness.database, 'item-2');
    expect(connection.institutionName).toBe('Cooperativa Exemplo');
  });

  it('should_save_pluggy_short_name_when_checking_account_name_is_in_brand_catalog', async () => {
    // Arrange
    renameBankAccount('item-1', 'Banco Santander Pessoa Física');
    renameBankAccount('item-2', 'PICPAY INSTITUIÇÃO DE PAGAMENTO S.A');
    renameBankAccount('item-3', 'BANCO INTER');
    // Act
    await runSync(harness.syncService);
    // Assert
    const names = await Promise.all(
      ['item-1', 'item-2', 'item-3'].map(
        async (itemId) => (await savedAccountOf(bankAccountIdOf(itemId))).name,
      ),
    );
    expect(names).toEqual(['Santander', 'PicPay', 'Inter']);
  });

  it('should_keep_product_name_when_credit_card_name_mentions_the_bank', async () => {
    // Arrange
    renameBankAccount('item-2', 'PICPAY INSTITUIÇÃO DE PAGAMENTO S.A');
    const creditCardId = renameCreditCard('item-2', 'PicPay Card Visa');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await savedAccountOf(creditCardId)).name).toBe('PicPay Card Visa');
  });

  it('should_keep_trimmed_checking_account_name_when_bank_is_not_in_brand_catalog', async () => {
    // Arrange
    renameBankAccount('item-2', ' Cooperativa Exemplo ');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await savedAccountOf(bankAccountIdOf('item-2'))).name).toBe('Cooperativa Exemplo');
  });

  it('should_leave_cash_account_untouched_when_syncing', async () => {
    // Arrange
    const cashAccountId = await insertAccountWith(harness.database.db, {
      type: 'cash',
      name: 'Dinheiro',
    });
    // Act
    await runSync(harness.syncService);
    // Assert
    const [cashAccount] = await harness.database.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, cashAccountId));
    expect(cashAccount?.name).toBe('Dinheiro');
  });

  it('should_list_transactions_with_short_account_name_when_synced', async () => {
    // Arrange
    renameBankAccount('item-1', 'Banco Santander Pessoa Física');
    await runSync(harness.syncService);
    const accountId = (await savedAccountOf(bankAccountIdOf('item-1'))).id;
    const today = todayInSaoPaulo(harness.clock.now);
    // Act
    const response = await harness.app.inject({
      method: 'GET',
      url: `/api/v1/transactions?accountId=${accountId}&from=${subtractDays(today, 365)}&to=${today}&limit=1`,
    });
    // Assert
    expect(response.json().items[0].account.name).toBe('Santander');
  });

  it('should_save_open_finance_transactions_without_effective_category_when_inserted', async () => {
    // Arrange
    const pending = newestTransaction(fixtureOf(harness.fixtures, 'item-2'), 'PENDING');
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await findTransaction(harness.database, pending.id)).toMatchObject({
      source: 'open_finance',
      status: 'pending',
      categoryId: null,
      categorySource: 'none',
      pluggyCategory: pending.category,
    });
  });
});

describe('sincronização seguinte', () => {
  it('should_replace_long_institution_name_when_connection_was_saved_before_brand_catalog', async () => {
    // Arrange
    renameBankAccount('item-3', 'Banco Sofisa S.A.');
    await runSync(harness.syncService);
    await harness.database.db
      .update(connections)
      .set({ institutionName: 'Banco Sofisa S.A.' })
      .where(eq(connections.pluggyItemId, 'item-3'));
    // Act
    await runSync(harness.syncService);
    // Assert
    const connection = await connectionOf(harness.database, 'item-3');
    expect(connection.institutionName).toBe('Banco Sofisa');
  });

  it('should_replace_long_checking_account_name_and_keep_original_in_raw_when_syncing_again', async () => {
    // Arrange
    renameBankAccount('item-3', 'Banco Sofisa S.A.');
    await runSync(harness.syncService);
    const pluggyAccountId = bankAccountIdOf('item-3');
    await harness.database.db
      .update(accounts)
      .set({ name: 'Banco Sofisa S.A.' })
      .where(eq(accounts.pluggyAccountId, pluggyAccountId));
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await savedAccountOf(pluggyAccountId)).toMatchObject({
      name: 'Banco Sofisa',
      raw: { name: 'Banco Sofisa S.A.' },
    });
  });

  it('should_not_create_rows_when_sync_runs_twice_without_changes', async () => {
    // Arrange
    await runSync(harness.syncService);
    const countsAfterFirstRun = await countRows(harness.database);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await countRows(harness.database)).toEqual(countsAfterFirstRun);
  });

  it('should_report_nothing_inserted_or_updated_when_sync_runs_twice_without_changes', async () => {
    // Arrange
    await runSync(harness.syncService);
    // Act
    const secondRun = await runSync(harness.syncService);
    // Assert
    expect(secondRun.stats).toMatchObject({
      transactionsInserted: 0,
      transactionsUpdated: 0,
      transactionsRemoved: 0,
    });
  });

  it('should_fetch_30_days_of_transactions_when_the_bank_was_synced_before', async () => {
    // Arrange
    await runSync(harness.syncService);
    harness.sdk.requestedWindows.length = 0;
    const today = todayInSaoPaulo(harness.clock.now);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(new Set(harness.sdk.requestedWindows.map((window) => window.from))).toEqual(
      new Set([subtractDays(today, 30)]),
    );
  });

  it('should_fetch_since_last_sync_when_bank_was_down_for_more_than_30_days', async () => {
    // Arrange: o consentimento vence, o banco fica 70 dias sem ler nada e depois é renovado.
    const firstSync = harness.clock.now;
    await runSync(harness.syncService);
    const items = harness.fixtures.map((fixture) => fixture.item);
    for (const item of items) item.consentExpiresAt = firstSync.toISOString();
    harness.clock.now = addDaysTo(firstSync, 30);
    await runSync(harness.syncService);
    for (const item of items) item.consentExpiresAt = '2028-01-01T00:00:00.000Z';
    harness.clock.now = addDaysTo(firstSync, 70);
    harness.sdk.requestedWindows.length = 0;
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(new Set(harness.sdk.requestedWindows.map((window) => window.from))).toEqual(
      new Set([subtractDays(todayInSaoPaulo(firstSync), 7)]),
    );
  });
});

describe('transações pendentes', () => {
  it('should_turn_pending_into_posted_without_duplicating_when_same_id_comes_back_posted', async () => {
    // Arrange
    const fixture = fixtureOf(harness.fixtures, 'item-2');
    const pending = newestTransaction(fixture, 'PENDING');
    await runSync(harness.syncService);
    const transactionCount = (await countRows(harness.database)).transactions;
    pending.status = 'POSTED';
    // Act
    await runSync(harness.syncService);
    // Assert
    expect({
      status: (await findTransaction(harness.database, pending.id))?.status,
      transactions: (await countRows(harness.database)).transactions,
    }).toEqual({ status: 'posted', transactions: transactionCount });
  });

  it('should_delete_pending_transaction_when_it_disappears_from_pluggy', async () => {
    // Arrange
    const fixture = fixtureOf(harness.fixtures, 'item-3');
    const pending = newestTransaction(fixture, 'PENDING');
    await runSync(harness.syncService);
    withoutTransaction(fixture, pending.id);
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    expect({
      row: await findTransaction(harness.database, pending.id),
      removed: run.stats?.transactionsRemoved,
    }).toEqual({ row: undefined, removed: 1 });
  });

  it('should_keep_posted_transaction_when_it_disappears_from_pluggy', async () => {
    // Arrange
    const fixture = fixtureOf(harness.fixtures, 'item-3');
    const posted = newestTransaction(fixture, 'POSTED');
    await runSync(harness.syncService);
    withoutTransaction(fixture, posted.id);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await findTransaction(harness.database, posted.id)).toBeDefined();
  });
});

describe('categoria escolhida pelo usuário', () => {
  it('should_keep_user_category_and_update_only_pluggy_category_when_pluggy_suggests_another', async () => {
    // Arrange
    const posted = newestTransaction(fixtureOf(harness.fixtures, 'item-1'), 'POSTED');
    await runSync(harness.syncService);
    const categoryId = await insertCategory(harness.database.db);
    await harness.database.db
      .update(transactions)
      .set({ categoryId, categorySource: 'user' })
      .where(eq(transactions.pluggyTransactionId, posted.id));
    posted.category = 'Outra categoria do Pluggy';
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await findTransaction(harness.database, posted.id)).toMatchObject({
      categoryId,
      categorySource: 'user',
      pluggyCategory: 'Outra categoria do Pluggy',
    });
  });
});

describe('transações manuais', () => {
  it('should_leave_manual_transactions_untouched_when_they_are_inside_the_window', async () => {
    // Arrange
    await runSync(harness.syncService);
    const [account] = await harness.database.db.select({ id: accounts.id }).from(accounts);
    if (!account) throw new Error('Teste: nenhuma conta sincronizada');
    const today = todayInSaoPaulo(harness.clock.now);
    // A manual pendente não existe na regra de produto; aqui ela prova que o filtro de origem protege.
    const manualRows = await harness.database.db
      .insert(transactions)
      .values([
        transactionValues(account.id, { source: 'manual', categorySource: 'user', date: today }),
        transactionValues(account.id, { source: 'manual', status: 'pending', date: today }),
      ])
      .returning();
    // Act
    await runSync(harness.syncService);
    // Assert
    const rowsAfterSync = await harness.database.db
      .select()
      .from(transactions)
      .where(eq(transactions.source, 'manual'));
    expect(rowsAfterSync).toEqual(expect.arrayContaining(manualRows));
  });
});

describe('falhas isoladas por banco', () => {
  it('should_sync_other_banks_and_finish_partial_when_one_consent_expired', async () => {
    // Arrange
    fixtureOf(harness.fixtures, 'item-3').item.consentExpiresAt = '2026-01-01T00:00:00.000Z';
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    const expired = await connectionOf(harness.database, 'item-3');
    expect({
      run: run.status,
      expired: expired.status,
      hasMessage: (expired.statusDetail ?? '').length > 0,
      syncedAccounts: (await countRows(harness.database)).accounts,
    }).toEqual({
      run: 'partial',
      expired: 'consent_expired',
      hasMessage: true,
      syncedAccounts: totalFixtureCounts(harness.fixtures.slice(0, 2)).accounts,
    });
  });

  it('should_save_nothing_from_a_bank_when_writing_fails_in_the_middle', async () => {
    // Arrange: parcela acima do `integer` do PostgreSQL passa no Zod e quebra na gravação das transações.
    const fixture = fixtureOf(harness.fixtures, 'item-2');
    const target = newestTransaction(fixture, 'POSTED');
    target.creditCardMetadata = { installmentNumber: 1, totalInstallments: 3_000_000_000 };
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    const connection = await connectionOf(harness.database, 'item-2');
    const savedAccounts = await harness.database.db
      .select()
      .from(accounts)
      .where(eq(accounts.connectionId, connection.id));
    expect({ run: run.status, connection: connection.status, savedAccounts }).toEqual({
      run: 'partial',
      connection: 'error',
      savedAccounts: [],
    });
  });

  it('should_save_nothing_from_a_bank_when_a_transaction_comes_without_amount', async () => {
    // Arrange
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const target = newestTransaction(fixture, 'POSTED');
    delete target.amount;
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    const connection = await connectionOf(harness.database, 'item-1');
    expect({
      run: run.status,
      connection: connection.status,
      lastSyncedAt: connection.lastSyncedAt,
      accounts: (await countRows(harness.database)).accounts,
    }).toEqual({
      run: 'partial',
      connection: 'error',
      lastSyncedAt: null,
      accounts: totalFixtureCounts(harness.fixtures.slice(1)).accounts,
    });
  });

  it('should_create_a_connection_when_a_new_item_id_is_added_to_the_list', async () => {
    // Arrange: primeiro a API conhece dois bancos; depois o terceiro entra no PLUGGY_ITEM_IDS.
    await harness.app.close();
    const twoBanks = buildSyncHarness({
      config: { ...TEST_CONFIG, pluggyItemIds: ['item-1', 'item-2'] },
    });
    await runSync(twoBanks.syncService);
    await twoBanks.app.close();
    harness = buildSyncHarness();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await connectionOf(harness.database, 'item-3')).status).toBe('ok');
  });
});

describe('falhas do banco de dados fora da gravação do item', () => {
  it('should_sync_following_banks_when_database_fails_while_ensuring_a_connection', async () => {
    // Arrange
    const ensure = ConnectionsRepository.prototype.ensure;
    vi.spyOn(ConnectionsRepository.prototype, 'ensure').mockImplementation(function (
      this: ConnectionsRepository,
      itemId,
      placeholderName,
    ) {
      if (itemId === 'item-2') return Promise.reject(new TypeError('db down'));
      return ensure.call(this, itemId, placeholderName);
    });
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    expect({
      run: run.status,
      first: (await connectionOf(harness.database, 'item-1')).status,
      third: (await connectionOf(harness.database, 'item-3')).status,
    }).toEqual({ run: 'partial', first: 'ok', third: 'ok' });
  });

  it('should_sync_following_banks_when_database_fails_while_updating_connection_status', async () => {
    // Arrange
    await runSync(harness.syncService);
    const failingId = (await connectionOf(harness.database, 'item-2')).id;
    const updateStatus = ConnectionsRepository.prototype.updateStatus;
    vi.spyOn(ConnectionsRepository.prototype, 'updateStatus').mockImplementation(function (
      this: ConnectionsRepository,
      connectionId,
      update,
    ) {
      if (connectionId === failingId) return Promise.reject(new TypeError('db down'));
      return updateStatus.call(this, connectionId, update);
    });
    harness.clock.now = new Date(harness.clock.now.getTime() + 3_600_000);
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    expect({
      run: run.status,
      thirdSyncedAt: (await connectionOf(harness.database, 'item-3')).lastSyncedAt,
    }).toEqual({ run: 'partial', thirdSyncedAt: harness.clock.now });
  });

  it('should_keep_real_stats_when_only_finishing_the_run_fails', async () => {
    // Arrange
    const finish = vi
      .spyOn(SyncRunsRepository.prototype, 'finish')
      .mockRejectedValueOnce(new TypeError('db down'));
    // Act
    const { finished } = await startRun(harness.syncService);
    const status = await finished;
    // Assert
    expect({
      status,
      finishedWith: finish.mock.calls.map(([, outcome]) => outcome.status),
      notClosedLog: harness.logLines.find((line) => line.msg === 'sync run not closed')?.errorType,
    }).toEqual({ status: 'success', finishedWith: ['success'], notClosedLog: 'TypeError' });
  });
});

describe('foto diária do saldo', () => {
  it('should_keep_one_snapshot_per_account_with_the_latest_balance_when_syncing_twice_a_day', async () => {
    // Arrange: 07:00 e 15:00 em São Paulo do mesmo dia.
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const [checking] = fixture.accounts;
    if (!checking) throw new Error('Teste: item sem conta');
    harness.clock.now = new Date('2026-11-04T10:00:00Z');
    await runSync(harness.syncService);
    checking.balance = 1234.56;
    harness.clock.now = new Date('2026-11-04T18:00:00Z');
    // Act
    await runSync(harness.syncService);
    // Assert
    const snapshots = await harness.database.db
      .select({ date: balanceSnapshots.date, balanceCents: balanceSnapshots.balanceCents })
      .from(balanceSnapshots)
      .innerJoin(accounts, eq(accounts.id, balanceSnapshots.accountId))
      .where(eq(accounts.pluggyAccountId, checking.id));
    expect({
      snapshots,
      total: (await countRows(harness.database)).balanceSnapshots,
    }).toEqual({
      snapshots: [{ date: '2026-11-04', balanceCents: 123456 }],
      total: totalFixtureCounts(harness.fixtures).accounts,
    });
  });
});

describe('vencimento do consentimento', () => {
  it('should_save_consent_expiry_when_pluggy_returns_it', async () => {
    // Arrange
    fixtureOf(harness.fixtures, 'item-1').item.consentExpiresAt = '2026-12-28T15:00:00.000Z';
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await connectionOf(harness.database, 'item-1')).consentExpiresAt).toEqual(
      new Date('2026-12-28T15:00:00.000Z'),
    );
  });

  it('should_save_consent_expiry_when_fetching_the_bank_data_fails_afterwards', async () => {
    // Arrange
    fixtureOf(harness.fixtures, 'item-2').item.consentExpiresAt = '2026-12-28T15:00:00.000Z';
    vi.spyOn(harness.sdk, 'fetchAccounts').mockRejectedValue(new TypeError('network down'));
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await connectionOf(harness.database, 'item-2')).consentExpiresAt).toEqual(
      new Date('2026-12-28T15:00:00.000Z'),
    );
  });

  it('should_save_null_when_pluggy_does_not_inform_the_consent_expiry', async () => {
    // Arrange
    await runSync(harness.syncService);
    fixtureOf(harness.fixtures, 'item-3').item.consentExpiresAt = null;
    harness.clock.now = new Date(harness.clock.now.getTime() + 3_600_000);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect((await connectionOf(harness.database, 'item-3')).consentExpiresAt).toBeNull();
  });
});
