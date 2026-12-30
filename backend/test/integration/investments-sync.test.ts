import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { alerts, investments, investmentSnapshots } from '../../src/db/schema.js';
import { todayInSaoPaulo } from '../../src/shared/dates.js';
import {
  buildSyncHarness,
  connectionOf,
  countRows,
  fixtureOf,
  newestTransaction,
  runSync,
  type SyncHarness,
} from './sync-harness.js';
import { connectTestDatabase, truncateAllTables } from './test-database.js';

let harness: SyncHarness;

beforeEach(async () => {
  const database = connectTestDatabase();
  await truncateAllTables(database);
  harness = buildSyncHarness({ database });
});

afterEach(async () => {
  await harness.app.close();
});

async function investmentsOfItem(pluggyItemId: string) {
  const connection = await connectionOf(harness.database, pluggyItemId);
  return harness.database.db
    .select()
    .from(investments)
    .where(eq(investments.connectionId, connection.id));
}

async function snapshotsOf(investmentId: string) {
  return harness.database.db
    .select()
    .from(investmentSnapshots)
    .where(eq(investmentSnapshots.investmentId, investmentId));
}

// Primeiro investimento do item com saldo, para o teste poder fazê-lo sumir.
function firstFundedInvestmentId(pluggyItemId: string): string {
  const funded = fixtureOf(harness.fixtures, pluggyItemId).investments.find(
    (investment) => investment.balance > 0,
  );
  if (!funded) throw new Error(`Teste: item ${pluggyItemId} sem investimento com saldo`);
  return funded.id;
}

const MS_PER_DAY = 86_400_000;

/** O item passa a vir com outra situação de coleta no Pluggy. */
function setItemCollection(pluggyItemId: string, collection: Record<string, unknown>): void {
  Object.assign(fixtureOf(harness.fixtures, pluggyItemId).item, collection);
}

const PARTIAL_WITHOUT_INVESTMENTS = {
  executionStatus: 'PARTIAL_SUCCESS',
  statusDetail: { investments: { isUpdated: false, lastUpdatedAt: null } },
};

async function positionOf(pluggyItemId: string, pluggyInvestmentId: string) {
  const investment = (await investmentsOfItem(pluggyItemId)).find(
    (row) => row.pluggyInvestmentId === pluggyInvestmentId,
  );
  if (!investment) throw new Error(`Teste: investimento ${pluggyInvestmentId} não existe`);
  const today = todayInSaoPaulo(harness.clock.now);
  const todaySnapshot = (await snapshotsOf(investment.id)).find(({ date }) => date === today);
  return { balance: investment.balanceCents, todaySnapshot: todaySnapshot?.balanceCents };
}

function removeInvestment(pluggyItemId: string, investmentId: string): void {
  const fixture = fixtureOf(harness.fixtures, pluggyItemId);
  fixture.investments = fixture.investments.filter((investment) => investment.id !== investmentId);
}

describe('subtipo do investimento', () => {
  it('should_save_the_subtype_when_pluggy_sends_it', async () => {
    // Arrange
    const expectedCdbCount = fixtureOf(harness.fixtures, 'item-1').investments.filter(
      (investment) => investment.subtype === 'CDB',
    ).length;
    // Act
    await runSync(harness.syncService);
    // Assert
    const saved = await investmentsOfItem('item-1');
    expect(saved.filter(({ subtype }) => subtype === 'CDB')).toHaveLength(expectedCdbCount);
  });

  it('should_save_null_subtype_when_pluggy_does_not_send_it', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    const target = fixtureOf(harness.fixtures, 'item-1').investments.find(
      ({ id }) => id === investmentId,
    );
    if (target) delete target.subtype;
    // Act
    await runSync(harness.syncService);
    // Assert
    const saved = await investmentsOfItem('item-1');
    expect(
      saved.find(({ pluggyInvestmentId }) => pluggyInvestmentId === investmentId)?.subtype,
    ).toBeNull();
  });
});

describe('campos de rentabilidade', () => {
  const RETURNS = {
    amountOriginal: 9000,
    amount: 10100,
    taxes: 200,
    taxes2: 0,
    balance: 9900,
    rate: 108,
    rateType: 'CDI',
    value: 1.12,
    dueDate: '2029-03-15T03:00:00.000Z',
  };

  /** O CDB do teste passa a vir com `fields` no Pluggy. */
  function setInvestmentFields(investmentId: string, fields: Record<string, unknown>): void {
    const target = fixtureOf(harness.fixtures, 'item-1').investments.find(
      ({ id }) => id === investmentId,
    );
    Object.assign(target ?? {}, fields);
  }

  async function storedInvestment(investmentId: string) {
    const position = (await investmentsOfItem('item-1')).find(
      ({ pluggyInvestmentId }) => pluggyInvestmentId === investmentId,
    );
    return { position, snapshots: await snapshotsOf(position?.id ?? '') };
  }

  it('should_save_the_fields_in_the_position_and_in_the_snapshot_when_the_bank_sends_them', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    setInvestmentFields(investmentId, RETURNS);
    // Act
    await runSync(harness.syncService);
    // Assert
    const { position, snapshots } = await storedInvestment(investmentId);
    expect(position).toMatchObject({
      balanceCents: 990000,
      appliedCents: 900000,
      grossCents: 1010000,
      incomeTaxCents: 20000,
      iofCents: 0,
      indexer: 'CDI',
      indexerPercent: 108,
      dueDate: '2029-03-15',
    });
    expect(snapshots).toEqual([
      expect.objectContaining({
        date: todayInSaoPaulo(harness.clock.now),
        balanceCents: 990000,
        appliedCents: 900000,
        grossCents: 1010000,
        unitPrice: 1.12,
      }),
    ]);
  });

  it('should_replace_the_stored_fields_when_the_bank_sends_other_values', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    setInvestmentFields(investmentId, RETURNS);
    await runSync(harness.syncService);
    setInvestmentFields(investmentId, { amount: 10200, rate: 110, value: 1.13, dueDate: null });
    // Act
    await runSync(harness.syncService);
    // Assert
    const { position, snapshots } = await storedInvestment(investmentId);
    expect(position).toMatchObject({ grossCents: 1020000, indexerPercent: 110, dueDate: null });
    expect(snapshots).toEqual([expect.objectContaining({ grossCents: 1020000, unitPrice: 1.13 })]);
  });

  it('should_leave_the_applied_amount_null_when_the_bank_sends_zero', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    setInvestmentFields(investmentId, { ...RETURNS, amountOriginal: 0 });
    // Act
    await runSync(harness.syncService);
    // Assert
    const { position, snapshots } = await storedInvestment(investmentId);
    expect(position?.appliedCents).toBeNull();
    expect(snapshots).toEqual([expect.objectContaining({ appliedCents: null })]);
  });

  it('should_save_the_position_and_finish_the_bank_when_the_rate_comes_in_another_format', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    setInvestmentFields(investmentId, { ...RETURNS, rate: '108%' });
    // Act
    const run = await runSync(harness.syncService);
    // Assert
    const { position, snapshots } = await storedInvestment(investmentId);
    expect({ status: run.status, percent: position?.indexerPercent, snapshots }).toEqual({
      status: 'success',
      percent: null,
      snapshots: [expect.objectContaining({ balanceCents: 990000, appliedCents: 900000 })],
    });
  });

  it('should_save_the_snapshot_without_applied_amount_nor_price_when_the_position_vanishes', async () => {
    // Arrange
    const investmentId = firstFundedInvestmentId('item-1');
    setInvestmentFields(investmentId, RETURNS);
    await runSync(harness.syncService);
    removeInvestment('item-1', investmentId);
    // Act
    await runSync(harness.syncService);
    // Assert
    const { snapshots } = await storedInvestment(investmentId);
    expect(snapshots).toEqual([
      expect.objectContaining({
        balanceCents: 0,
        appliedCents: null,
        grossCents: 0,
        unitPrice: null,
      }),
    ]);
  });
});

describe('investimento que sumiu da resposta do banco', () => {
  it('should_zero_the_position_and_save_a_zero_snapshot_when_the_bank_stops_returning_it', async () => {
    // Arrange
    await runSync(harness.syncService);
    const vanishedId = firstFundedInvestmentId('item-1');
    removeInvestment('item-1', vanishedId);
    // Act
    await runSync(harness.syncService);
    // Assert
    const vanished = (await investmentsOfItem('item-1')).find(
      ({ pluggyInvestmentId }) => pluggyInvestmentId === vanishedId,
    );
    const today = todayInSaoPaulo(harness.clock.now);
    const todaySnapshot = (await snapshotsOf(vanished?.id ?? '')).find(
      ({ date }) => date === today,
    );
    expect({ balance: vanished?.balanceCents, snapshot: todaySnapshot?.balanceCents }).toEqual({
      balance: 0,
      snapshot: 0,
    });
  });

  it('should_keep_the_other_banks_positions_when_one_bank_returns_an_empty_list', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await investmentsOfItem('item-2');
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    // Act
    await runSync(harness.syncService);
    // Assert
    const after = await investmentsOfItem('item-2');
    expect(after.map(({ balanceCents }) => balanceCents)).toEqual(
      before.map(({ balanceCents }) => balanceCents),
    );
  });

  it('should_not_zero_vanished_positions_when_investments_collection_is_partial', async () => {
    // Arrange
    await runSync(harness.syncService);
    const vanishedId = firstFundedInvestmentId('item-1');
    const { balance } = await positionOf('item-1', vanishedId);
    removeInvestment('item-1', vanishedId);
    setItemCollection('item-1', PARTIAL_WITHOUT_INVESTMENTS);
    harness.clock.now = new Date(harness.clock.now.getTime() + MS_PER_DAY);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await positionOf('item-1', vanishedId)).toEqual({ balance, todaySnapshot: undefined });
  });

  it('should_not_zero_vanished_positions_when_item_is_updating', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await investmentsOfItem('item-1');
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    setItemCollection('item-1', { status: 'UPDATING', executionStatus: 'INVESTMENTS_IN_PROGRESS' });
    // Act
    await runSync(harness.syncService);
    // Assert
    const after = await investmentsOfItem('item-1');
    expect(after.map(({ balanceCents }) => balanceCents)).toEqual(
      before.map(({ balanceCents }) => balanceCents),
    );
  });

  it('should_zero_vanished_positions_when_partial_success_collected_investments', async () => {
    // Arrange
    await runSync(harness.syncService);
    const vanishedId = firstFundedInvestmentId('item-1');
    removeInvestment('item-1', vanishedId);
    setItemCollection('item-1', {
      executionStatus: 'PARTIAL_SUCCESS',
      statusDetail: { investments: { isUpdated: true, lastUpdatedAt: null } },
    });
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await positionOf('item-1', vanishedId)).toEqual({ balance: 0, todaySnapshot: 0 });
  });

  it('should_save_zero_snapshot_when_pluggy_returns_total_withdrawal_during_partial_collection', async () => {
    // Arrange
    await runSync(harness.syncService);
    const withdrawnId = firstFundedInvestmentId('item-1');
    const withdrawn = fixtureOf(harness.fixtures, 'item-1').investments.find(
      ({ id }) => id === withdrawnId,
    );
    if (!withdrawn) throw new Error('Teste: investimento não existe');
    Object.assign(withdrawn, { balance: 0, status: 'TOTAL_WITHDRAWAL' });
    setItemCollection('item-1', PARTIAL_WITHOUT_INVESTMENTS);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await positionOf('item-1', withdrawnId)).toEqual({ balance: 0, todaySnapshot: 0 });
  });

  it('should_not_change_investments_when_the_bank_sync_fails', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await investmentsOfItem('item-2');
    const fixture = fixtureOf(harness.fixtures, 'item-2');
    fixture.investments = [];
    // Parcela acima do `integer` do PostgreSQL passa no Zod e quebra a gravação do banco.
    newestTransaction(fixture, 'POSTED').creditCardMetadata = {
      installmentNumber: 1,
      totalInstallments: 3_000_000_000,
    };
    // Act
    await runSync(harness.syncService);
    // Assert
    const after = await investmentsOfItem('item-2');
    expect(after.map(({ balanceCents }) => balanceCents)).toEqual(
      before.map(({ balanceCents }) => balanceCents),
    );
  });

  it('should_restore_the_position_when_the_investment_comes_back', async () => {
    // Arrange
    await runSync(harness.syncService);
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const vanishedId = firstFundedInvestmentId('item-1');
    const original = fixture.investments.find(({ id }) => id === vanishedId);
    removeInvestment('item-1', vanishedId);
    await runSync(harness.syncService);
    if (original) fixture.investments.push(original);
    // Act
    await runSync(harness.syncService);
    // Assert
    const restored = (await investmentsOfItem('item-1')).find(
      ({ pluggyInvestmentId }) => pluggyInvestmentId === vanishedId,
    );
    expect(restored?.balanceCents).toBe(Math.round((original?.balance ?? 0) * 100));
  });

  it('should_not_duplicate_snapshots_when_syncing_twice_on_the_same_day', async () => {
    // Arrange
    await runSync(harness.syncService);
    removeInvestment('item-1', firstFundedInvestmentId('item-1'));
    // Act
    await runSync(harness.syncService);
    // Assert
    const counts = await countRows(harness.database);
    expect(counts.investmentSnapshots).toBe(counts.investments);
  });
});

describe('banco que deixa de mandar investimentos com saldo', () => {
  function advanceOneDay(): void {
    harness.clock.now = new Date(harness.clock.now.getTime() + MS_PER_DAY);
  }

  function withdrawEverything(pluggyItemId: string): void {
    for (const investment of fixtureOf(harness.fixtures, pluggyItemId).investments) {
      Object.assign(investment, { balance: 0, status: 'TOTAL_WITHDRAWAL' });
    }
  }

  /** O dia dos valores mantidos, igual em todas as posições com saldo do banco; nulo = nenhuma. */
  async function heldFrom(pluggyItemId: string): Promise<string | null> {
    const funded = (await investmentsOfItem(pluggyItemId)).filter((row) => row.balanceCents !== 0);
    const days = [...new Set(funded.map((row) => row.heldFrom))];
    if (days.length > 1) throw new Error(`Teste: marcas diferentes em ${pluggyItemId}`);
    return days[0] ?? null;
  }

  async function balancesById(pluggyItemId: string): Promise<Record<string, number>> {
    const rows = await investmentsOfItem(pluggyItemId);
    return Object.fromEntries(rows.map((row) => [row.pluggyInvestmentId ?? '', row.balanceCents]));
  }

  /** As posições que ganharam a foto de hoje, com o saldo da foto. */
  async function todaySnapshots(pluggyItemId: string): Promise<Record<string, number>> {
    const today = todayInSaoPaulo(harness.clock.now);
    const entries: [string, number][] = [];
    for (const row of await investmentsOfItem(pluggyItemId)) {
      const snapshot = (await snapshotsOf(row.id)).find(({ date }) => date === today);
      if (snapshot) entries.push([row.pluggyInvestmentId ?? '', snapshot.balanceCents]);
    }
    return Object.fromEntries(entries);
  }

  async function fundedTodaySnapshots(pluggyItemId: string): Promise<Record<string, number>> {
    const snapshots = Object.entries(await todaySnapshots(pluggyItemId));
    return Object.fromEntries(snapshots.filter(([, balanceCents]) => balanceCents !== 0));
  }

  function fundedInvestmentOf(pluggyItemId: string) {
    const fundedId = firstFundedInvestmentId(pluggyItemId);
    const funded = fixtureOf(harness.fixtures, pluggyItemId).investments.find(
      ({ id }) => id === fundedId,
    );
    if (!funded) throw new Error(`Teste: investimento ${fundedId} não existe`);
    return funded;
  }

  const BOUGHT_LATER = { purchaseDate: '2026-12-22T03:00:00.000Z' };

  // Um título já resgatado no item-1, além dos que têm saldo.
  function addRedeemedInvestment(): string {
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const [first] = fixture.investments;
    if (!first) throw new Error('Teste: item-1 sem investimentos');
    const redeemed = { ...first, id: 'redeemed-before', balance: 0, status: 'TOTAL_WITHDRAWAL' };
    fixture.investments.push(redeemed);
    return redeemed.id;
  }

  it('should_keep_the_positions_and_mark_the_bank_when_everything_comes_redeemed_at_once', async () => {
    // Arrange
    const redeemedId = addRedeemedInvestment();
    await runSync(harness.syncService);
    const before = await investmentsOfItem('item-1');
    const lastGoodDay = todayInSaoPaulo(harness.clock.now);
    const alreadyZero = before.filter(({ balanceCents }) => balanceCents === 0);
    withdrawEverything('item-1');
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    const after = await investmentsOfItem('item-1');
    const state = (rows: typeof before) =>
      rows
        .filter(({ balanceCents }) => balanceCents !== 0)
        .map(({ id, balanceCents, raw }) => ({ id, balanceCents, raw }))
        .sort((left, right) => left.id.localeCompare(right.id));
    expect(state(after)).toEqual(state(before));
    expect(await todaySnapshots('item-1')).toEqual(
      Object.fromEntries(alreadyZero.map((row) => [row.pluggyInvestmentId, 0])),
    );
    expect(alreadyZero.map((row) => row.pluggyInvestmentId)).toContain(redeemedId);
    expect(await heldFrom('item-1')).toBe(lastGoodDay);
  });

  it('should_keep_the_positions_when_everything_comes_redeemed_during_a_partial_collection', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await balancesById('item-1');
    withdrawEverything('item-1');
    setItemCollection('item-1', PARTIAL_WITHOUT_INVESTMENTS);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await balancesById('item-1')).toEqual(before);
    expect(await heldFrom('item-1')).not.toBeNull();
  });

  it('should_keep_the_positions_without_a_snapshot_when_the_list_comes_empty', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await balancesById('item-1');
    const lastGoodDay = todayInSaoPaulo(harness.clock.now);
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await balancesById('item-1')).toEqual(before);
    expect(await todaySnapshots('item-1')).toEqual({});
    expect(await heldFrom('item-1')).toBe(lastGoodDay);
  });

  // O que o Pluggy mandou do Inter em 29/12/2026.
  it('should_keep_the_old_positions_for_days_when_a_new_one_comes_with_everything_redeemed', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await balancesById('item-1');
    const lastGoodDay = todayInSaoPaulo(harness.clock.now);
    const newId = 'bought-meanwhile';
    const newInvestment = { ...fundedInvestmentOf('item-1'), id: newId, ...BOUGHT_LATER };
    withdrawEverything('item-1');
    fixtureOf(harness.fixtures, 'item-1').investments.push(newInvestment);
    const expectedNew = { [newId]: Math.round(newInvestment.balance * 100) };
    advanceOneDay();
    await runSync(harness.syncService);
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await balancesById('item-1')).toEqual({ ...before, ...expectedNew });
    expect(await fundedTodaySnapshots('item-1')).toEqual(expectedNew);
    const marks = (await investmentsOfItem('item-1')).map((row) => [
      row.pluggyInvestmentId,
      row.heldFrom,
    ]);
    const isKept = (id: string) => (before[id] ?? 0) !== 0;
    expect(Object.fromEntries(marks)).toEqual(
      Object.fromEntries(marks.map(([id]) => [id, isKept(id ?? '') ? lastGoodDay : null])),
    );
  });

  it('should_keep_the_first_date_when_the_bank_stays_empty_for_days', async () => {
    // Arrange
    await runSync(harness.syncService);
    const lastGoodDay = todayInSaoPaulo(harness.clock.now);
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    advanceOneDay();
    await runSync(harness.syncService);
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await heldFrom('item-1')).toBe(lastGoodDay);
  });

  it('should_not_mark_the_bank_when_an_updating_item_returns_an_empty_list', async () => {
    // Arrange
    await runSync(harness.syncService);
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    setItemCollection('item-1', { status: 'UPDATING', executionStatus: 'INVESTMENTS_IN_PROGRESS' });
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await heldFrom('item-1')).toBeNull();
  });

  it('should_save_zero_snapshots_without_marking_when_the_bank_was_already_zeroed', async () => {
    // Arrange
    withdrawEverything('item-1');
    await runSync(harness.syncService);
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await todaySnapshots('item-1')).toEqual(await balancesById('item-1'));
    expect(await heldFrom('item-1')).toBeNull();
  });

  it('should_not_mark_the_bank_when_the_list_is_empty_and_everything_was_already_zeroed', async () => {
    // Arrange
    withdrawEverything('item-1');
    await runSync(harness.syncService);
    fixtureOf(harness.fixtures, 'item-1').investments = [];
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await heldFrom('item-1')).toBeNull();
  });

  it('should_save_the_new_values_and_clear_the_mark_when_the_bank_comes_back', async () => {
    // Arrange
    await runSync(harness.syncService);
    const before = await balancesById('item-1');
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const original = fixture.investments;
    fixture.investments = [];
    advanceOneDay();
    await runSync(harness.syncService);
    fixture.investments = original;
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await todaySnapshots('item-1')).toEqual(before);
    expect(await heldFrom('item-1')).toBeNull();
  });

  it('should_zero_the_old_positions_when_the_bank_comes_back_with_new_ids', async () => {
    // Arrange
    await runSync(harness.syncService);
    const totalOf = (balances: Record<string, number>) =>
      Object.values(balances).reduce((sum, balance) => sum + balance, 0);
    const oldBalances = await balancesById('item-1');
    const before = totalOf(oldBalances);
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const original = fixture.investments;
    fixture.investments = [];
    await runSync(harness.syncService);
    fixture.investments = original.map((row) => ({ ...row, id: `new-${row.id}` }));
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(totalOf(await balancesById('item-1'))).toBe(before);
    expect(await heldFrom('item-1')).toBeNull();
    const zeroed = Object.fromEntries(Object.keys(oldBalances).map((id) => [id, 0]));
    expect(await todaySnapshots('item-1')).toMatchObject(zeroed);
  });

  it('should_zero_only_the_redeemed_position_when_the_others_came_back_after_a_hold', async () => {
    // Arrange
    await runSync(harness.syncService);
    const fixture = fixtureOf(harness.fixtures, 'item-1');
    const original = fixture.investments;
    fixture.investments = [];
    advanceOneDay();
    await runSync(harness.syncService);
    fixture.investments = original;
    await runSync(harness.syncService);
    const redeemedId = firstFundedInvestmentId('item-1');
    const before = await balancesById('item-1');
    removeInvestment('item-1', redeemedId);
    // Act
    await runSync(harness.syncService);
    // Assert
    expect(await balancesById('item-1')).toEqual({ ...before, [redeemedId]: 0 });
  });

  it('should_ask_for_the_december_31_snapshot_when_the_positions_are_held', async () => {
    // Arrange
    harness.clock.now = new Date('2026-12-30T13:00:00Z');
    await runSync(harness.syncService);
    // Data fixa: com o `now()` padrão, o teste mudaria de resultado depois de 31/12/2026.
    await harness.database.db
      .update(investments)
      .set({ createdAt: new Date('2026-06-01T12:00:00Z') });
    withdrawEverything('item-1');
    advanceOneDay();
    // Act
    await runSync(harness.syncService);
    // Assert
    const pending = await harness.database.db
      .select()
      .from(alerts)
      .where(eq(alerts.type, 'year_end_snapshot_pending'));
    expect(pending).toHaveLength(1);
    expect(pending[0]?.message).toMatch(/foto de 31\/12 de \d+ investimentos?\./);
  });
});
