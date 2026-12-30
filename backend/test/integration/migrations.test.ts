import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';

import { createDatabase } from '../../src/db/database.js';
import { runMigrations } from '../../src/db/migrate.js';
import { investments, investmentSnapshots } from '../../src/db/schema.js';
import { PLUGGY_INVESTMENT_SAMPLES } from '../helpers/pluggy-investment-samples.js';
import { connectTestDatabase } from './test-database.js';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));
const JOURNAL_FILE = new URL('../../drizzle/meta/_journal.json', import.meta.url);
const journalSchema = z.looseObject({ entries: z.array(z.looseObject({ tag: z.string() })) });
const JOURNAL = journalSchema.parse(JSON.parse(readFileSync(JOURNAL_FILE, 'utf-8')));
const MIGRATION_COUNT = JOURNAL.entries.length;
const REVIEW_INBOX_MIGRATION = '0012_add_review_inbox';
const AUTO_REVIEW_MIGRATION = '0016_add_auto_review';
const PURCHASE_DATE_MIGRATION = '0017_add_purchase_date';
const HOLD_INVESTMENTS_MIGRATION = '0018_hold_vanished_investments';
const INVESTMENT_RETURNS_MIGRATION = '0019_add_investment_returns';
const REVIEW_CHECK_DATABASE = 'review_migration_check';

/** Cópia da pasta de migrations só até antes de `tag`, para montar um banco no estado anterior. */
function migrationsFolderBefore(tag: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'valora-migrations-'));
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const cut = JOURNAL.entries.findIndex((entry) => entry.tag === tag);
  const journal = { ...JOURNAL, entries: JOURNAL.entries.slice(0, cut) };
  writeFileSync(join(folder, 'meta', '_journal.json'), JSON.stringify(journal));
  return folder;
}

function databaseUrlFor(databaseName: string): string {
  const url = new URL(inject('databaseUrl'));
  url.pathname = `/${databaseName}`;
  return url.toString();
}

const TABLES = [
  'accounts',
  'alerts',
  'balance_snapshots',
  'budgets',
  'categories',
  'category_rules',
  'connections',
  'credit_card_bills',
  'dismissed_rule_suggestions',
  'goal_contributions',
  'goal_links',
  'goals',
  'investment_snapshots',
  'investments',
  'market_indices',
  'planned_entries',
  'planned_entry_occurrences',
  'pluggy_category_mappings',
  'push_subscriptions',
  'sync_runs',
  'tags',
  'transaction_tags',
  'transactions',
];

describe('migrations', () => {
  const database = connectTestDatabase();

  afterAll(async () => {
    await database.pool.end();
  });

  async function listPublicTables(): Promise<string[]> {
    const result = await database.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );
    return result.rows.map((row) => row.table_name);
  }

  it('should_create_every_table_when_migrations_run_on_an_empty_database', async () => {
    // Arrange (o global-setup já aplicou as migrations num banco vazio)
    // Act
    const tables = await listPublicTables();
    // Assert
    expect(tables).toEqual(TABLES);
  });

  it('should_change_nothing_when_migrations_run_again', async () => {
    // Arrange
    const tablesBefore = await listPublicTables();
    // Act
    await runMigrations(database.db);
    const tablesAfter = await listPublicTables();
    // Assert
    expect(tablesAfter).toEqual(tablesBefore);
  });

  it('should_create_the_nullable_archived_at_column_in_connections', async () => {
    // Arrange
    // Act
    const result = await database.db.execute<{ is_nullable: string; data_type: string }>(
      sql`select is_nullable, data_type from information_schema.columns where table_name = 'connections' and column_name = 'archived_at'`,
    );
    // Assert
    expect(result.rows[0]).toEqual({ is_nullable: 'YES', data_type: 'timestamp with time zone' });
  });

  it('should_accept_the_item_not_found_connection_status', async () => {
    // Arrange
    // Act
    const insert = database.db.execute(
      sql`insert into connections (pluggy_item_id, institution_name, status) values ('migration-check-item', 'Banco', 'item_not_found')`,
    );
    // Assert
    await expect(insert).resolves.toBeDefined();
    await database.db.execute(
      sql`delete from connections where pluggy_item_id = 'migration-check-item'`,
    );
  });

  it('should_still_reject_an_unknown_connection_status', async () => {
    // Arrange
    // Act
    const insert = database.db.execute(
      sql`insert into connections (pluggy_item_id, institution_name, status) values ('migration-check-bad', 'Banco', 'desconhecido')`,
    );
    // Assert
    await expect(insert).rejects.toThrow();
  });

  it('should_not_register_the_migration_twice_when_migrations_run_again', async () => {
    // Arrange
    await runMigrations(database.db);
    // Act
    const result = await database.db.execute<{ total: string }>(
      sql`select count(*) as total from drizzle.__drizzle_migrations`,
    );
    // Assert
    expect(result.rows[0]?.total).toBe(String(MIGRATION_COUNT));
  });

  describe('0012_add_review_inbox', () => {
    async function insertTransactionWithRawSql(
      reviewCheck: ReturnType<typeof createDatabase>,
      description: string,
    ): Promise<void> {
      await reviewCheck.db.execute(sql`
        insert into transactions (account_id, source, date, description, description_normalized, amount_cents, status)
        select id, 'manual', '2026-11-03', ${description}, ${description}, -100, 'posted' from accounts limit 1
      `);
    }

    async function reviewedByDescription(
      reviewCheck: ReturnType<typeof createDatabase>,
    ): Promise<Record<string, boolean>> {
      const result = await reviewCheck.db.execute<{ description: string; is_reviewed: boolean }>(
        sql`select description, reviewed_at is not null as is_reviewed from transactions order by description`,
      );
      return Object.fromEntries(result.rows.map((row) => [row.description, row.is_reviewed]));
    }

    it('should_mark_existing_transactions_as_reviewed_and_leave_new_ones_unreviewed', async () => {
      // Arrange
      await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      await database.db.execute(sql.raw(`create database ${REVIEW_CHECK_DATABASE}`));
      const reviewCheck = createDatabase(databaseUrlFor(REVIEW_CHECK_DATABASE));
      const previousFolder = migrationsFolderBefore(REVIEW_INBOX_MIGRATION);
      try {
        await migrate(reviewCheck.db, { migrationsFolder: previousFolder });
        await reviewCheck.db.execute(
          sql`insert into accounts (type, name) values ('cash', 'Dinheiro')`,
        );
        await insertTransactionWithRawSql(reviewCheck, 'antes');
        // Act
        await runMigrations(reviewCheck.db);
        await insertTransactionWithRawSql(reviewCheck, 'depois');
        // Assert
        expect(await reviewedByDescription(reviewCheck)).toEqual({ antes: true, depois: false });
      } finally {
        await reviewCheck.pool.end();
        rmSync(previousFolder, { recursive: true, force: true });
        await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      }
    });
  });

  describe('0016_add_auto_review', () => {
    it('should_keep_existing_transactions_without_the_auto_review_mark', async () => {
      // Arrange
      await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      await database.db.execute(sql.raw(`create database ${REVIEW_CHECK_DATABASE}`));
      const reviewCheck = createDatabase(databaseUrlFor(REVIEW_CHECK_DATABASE));
      const previousFolder = migrationsFolderBefore(AUTO_REVIEW_MIGRATION);
      try {
        await migrate(reviewCheck.db, { migrationsFolder: previousFolder });
        await reviewCheck.db.execute(sql`
          with cash as (insert into accounts (type, name) values ('cash', 'Dinheiro') returning id)
          insert into transactions (account_id, source, date, description, description_normalized, amount_cents, status, reviewed_at)
          select id, 'manual', '2026-11-03', 'antes', 'ANTES', -100, 'posted', now() from cash
        `);
        // Act
        await runMigrations(reviewCheck.db);
        // Assert
        const result = await reviewCheck.db.execute(
          sql`select is_auto_reviewed, reviewed_at is not null as is_reviewed from transactions`,
        );
        expect(result.rows).toEqual([{ is_auto_reviewed: false, is_reviewed: true }]);
      } finally {
        await reviewCheck.pool.end();
        rmSync(previousFolder, { recursive: true, force: true });
        await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      }
    });
  });

  describe('0017_add_purchase_date', () => {
    const RAW_BY_DESCRIPTION = {
      'compra à noite': { creditCardMetadata: { purchaseDate: '2026-12-18T01:30:00.000Z' } },
      'compra à tarde': { creditCardMetadata: { purchaseDate: '2026-12-17T14:40:15.000Z' } },
      'compra só com o dia': { creditCardMetadata: { purchaseDate: '2026-06-23T00:00:00.000Z' } },
      'data inválida': { creditCardMetadata: { purchaseDate: '2026-13-45T00:00:00.000Z' } },
      'sem data': { creditCardMetadata: { installmentNumber: 1 } },
      'sem metadados': { creditCardMetadata: null },
      'texto qualquer': { creditCardMetadata: { purchaseDate: 'ontem' } },
    };

    it('should_fill_the_purchase_day_in_sao_paulo_from_the_stored_raw', async () => {
      // Arrange
      await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      await database.db.execute(sql.raw(`create database ${REVIEW_CHECK_DATABASE}`));
      const reviewCheck = createDatabase(databaseUrlFor(REVIEW_CHECK_DATABASE));
      const previousFolder = migrationsFolderBefore(PURCHASE_DATE_MIGRATION);
      try {
        await migrate(reviewCheck.db, { migrationsFolder: previousFolder });
        await reviewCheck.db.execute(sql`
          with card as (insert into accounts (type, name) values ('credit_card', 'GOLD') returning id)
          insert into transactions (account_id, source, date, description, description_normalized, amount_cents, status, raw)
          select card.id, 'open_finance', '2026-12-17', entry.key, entry.key, -100, 'posted', entry.value
          from card, jsonb_each(${JSON.stringify(RAW_BY_DESCRIPTION)}::jsonb) as entry
        `);
        // Act
        await runMigrations(reviewCheck.db);
        // Assert
        const result = await reviewCheck.db.execute<{ description: string; day: string | null }>(
          sql`select description, purchase_date::text as day from transactions`,
        );
        expect(Object.fromEntries(result.rows.map((row) => [row.description, row.day]))).toEqual({
          'compra à noite': '2026-12-17',
          'compra à tarde': '2026-12-17',
          'compra só com o dia': '2026-06-23',
          'data inválida': null,
          'sem data': null,
          'sem metadados': null,
          'texto qualquer': null,
        });
      } finally {
        await reviewCheck.pool.end();
        rmSync(previousFolder, { recursive: true, force: true });
        await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      }
    });
  });

  describe('0018_hold_vanished_investments', () => {
    /** Cada banco com as posições: saldo atual e as fotos por dia. */
    interface SeededPosition {
      readonly balance: number;
      readonly snapshots: Readonly<Record<string, number>>;
    }

    const BANKS: Readonly<Record<string, Readonly<Record<string, SeededPosition>>>> = {
      zerado: {
        a: { balance: 0, snapshots: { '2026-12-19': 100, '2026-12-20': 0, '2026-12-21': 0 } },
        b: { balance: 0, snapshots: { '2026-12-19': 200, '2026-12-20': 0, '2026-12-21': 0 } },
        antes: { balance: 0, snapshots: { '2026-12-05': 300, '2026-12-06': 0, '2026-12-20': 0 } },
      },
      voltou: {
        c: { balance: 410, snapshots: { '2026-12-19': 400, '2026-12-20': 0, '2026-12-21': 410 } },
      },
      novembro: {
        d: { balance: 0, snapshots: { '2026-11-10': 500, '2026-11-11': 0, '2026-12-20': 0 } },
      },
      parcial: {
        e: { balance: 0, snapshots: { '2026-12-19': 600, '2026-12-20': 0 } },
        f: { balance: 700, snapshots: { '2026-12-19': 700, '2026-12-20': 700 } },
      },
      arquivado: {
        g: { balance: 0, snapshots: { '2026-12-19': 800, '2026-12-20': 0 } },
      },
    };

    async function seed(checkDatabase: ReturnType<typeof createDatabase>): Promise<void> {
      const { db } = checkDatabase;
      for (const [bank, positions] of Object.entries(BANKS)) {
        await db.execute(sql`
          insert into connections (pluggy_item_id, institution_name, archived_at)
          values (${bank}, ${bank}, ${bank === 'arquivado' ? '2026-12-22' : null}::timestamptz)
        `);
        for (const [name, { balance, snapshots }] of Object.entries(positions)) {
          await db.execute(sql`
            with position as (
              insert into investments (connection_id, pluggy_investment_id, name, type, balance_cents, raw)
              select id, ${name}, ${name}, 'FIXED_INCOME', ${balance}, '{"status":"TOTAL_WITHDRAWAL"}'
              from connections where pluggy_item_id = ${bank} returning id
            )
            insert into investment_snapshots (investment_id, date, balance_cents)
            select position.id, entry.key::date, entry.value::bigint
            from position, jsonb_each_text(${JSON.stringify(snapshots)}::jsonb) as entry
          `);
        }
      }
      await db.execute(sql`
        with position as (
          insert into investments (source, institution_name, name, type, balance_cents, balance_updated_on)
          values ('manual', 'INCO', 'manual', 'MUTUAL_FUND', 0, '2026-12-20') returning id
        )
        insert into investment_snapshots (investment_id, date, balance_cents)
        select position.id, day::date, cents from position,
          (values ('2026-12-19', 900), ('2026-12-20', 0)) as entry(day, cents)
      `);
    }

    async function positionsByName(checkDatabase: ReturnType<typeof createDatabase>) {
      const result = await checkDatabase.db.execute<{
        name: string;
        balance: number;
        snapshots: Record<string, number>;
      }>(sql`
        select i.name, i.balance_cents::int as balance, jsonb_object_agg(s.date::text, s.balance_cents) as snapshots
        from investments i join investment_snapshots s on s.investment_id = i.id group by i.id
      `);
      return Object.fromEntries(
        result.rows.map(({ name, balance, snapshots }) => [name, { balance, snapshots }]),
      );
    }

    async function heldBanks(checkDatabase: ReturnType<typeof createDatabase>) {
      const result = await checkDatabase.db.execute(
        sql`select institution_name as bank, investments_held_from::text as day from connections where investments_held_from is not null`,
      );
      return result.rows;
    }

    it('should_restore_only_the_positions_of_a_bank_zeroed_at_once_since_december', async () => {
      // Arrange
      await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      await database.db.execute(sql.raw(`create database ${REVIEW_CHECK_DATABASE}`));
      const checkDatabase = createDatabase(databaseUrlFor(REVIEW_CHECK_DATABASE));
      const previousFolder = migrationsFolderBefore(HOLD_INVESTMENTS_MIGRATION);
      try {
        await migrate(checkDatabase.db, { migrationsFolder: previousFolder });
        await seed(checkDatabase);
        // Act
        await runMigrations(checkDatabase.db);
        // Assert
        expect(await positionsByName(checkDatabase)).toEqual({
          a: { balance: 100, snapshots: { '2026-12-19': 100 } },
          b: { balance: 200, snapshots: { '2026-12-19': 200 } },
          antes: BANKS.zerado?.antes,
          c: { balance: 410, snapshots: { '2026-12-19': 400, '2026-12-21': 410 } },
          d: BANKS.novembro?.d,
          e: BANKS.parcial?.e,
          f: BANKS.parcial?.f,
          g: BANKS.arquivado?.g,
          manual: { balance: 0, snapshots: { '2026-12-19': 900, '2026-12-20': 0 } },
        });
        expect(await heldBanks(checkDatabase)).toEqual([{ bank: 'zerado', day: '2026-12-19' }]);
      } finally {
        await checkDatabase.pool.end();
        rmSync(previousFolder, { recursive: true, force: true });
        await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      }
    });
  });

  describe('0019_add_investment_returns', () => {
    const SAMPLES: typeof PLUGGY_INVESTMENT_SAMPLES = {
      ...PLUGGY_INVESTMENT_SAMPLES,
      // Banco com os valores mantidos: o saldo é o da última foto e o `raw` já diz "resgatado".
      held_by_the_app: {
        raw: {
          ...PLUGGY_INVESTMENT_SAMPLES.cdb?.raw,
          status: 'TOTAL_WITHDRAWAL',
          balance: 0,
          amount: 0,
        },
        expected: {
          ...PLUGGY_INVESTMENT_SAMPLES.cdb?.expected,
          grossCents: null,
          incomeTaxCents: null,
          iofCents: null,
        },
      },
    };
    const RAW_BY_NAME = Object.fromEntries(
      Object.entries(SAMPLES).map(([name, { raw }]) => [name, { balance: 9900, ...raw }]),
    );

    async function seed(checkDatabase: ReturnType<typeof createDatabase>): Promise<void> {
      await checkDatabase.db.execute(sql`
        with bank as (
          insert into connections (pluggy_item_id, institution_name) values ('banco', 'Banco') returning id
        ), position as (
          insert into investments (connection_id, pluggy_investment_id, name, type, balance_cents, raw)
          select bank.id, entry.key, entry.key, 'FIXED_INCOME', 990000, entry.value
          from bank, jsonb_each(${JSON.stringify(RAW_BY_NAME)}::jsonb) as entry returning id
        )
        insert into investment_snapshots (investment_id, date, balance_cents)
        select id, '2026-12-19', 980000 from position
      `);
      await checkDatabase.db.execute(sql`
        insert into investments (source, institution_name, name, type, balance_cents, balance_updated_on)
        values ('manual', 'INCO', 'manual', 'MUTUAL_FUND', 990000, '2026-12-20')
      `);
    }

    it('should_fill_the_return_fields_from_the_stored_raw_and_leave_old_snapshots_alone', async () => {
      // Arrange
      await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      await database.db.execute(sql.raw(`create database ${REVIEW_CHECK_DATABASE}`));
      const checkDatabase = createDatabase(databaseUrlFor(REVIEW_CHECK_DATABASE));
      const previousFolder = migrationsFolderBefore(INVESTMENT_RETURNS_MIGRATION);
      try {
        await migrate(checkDatabase.db, { migrationsFolder: previousFolder });
        await seed(checkDatabase);
        // Act
        await runMigrations(checkDatabase.db);
        // Assert
        const stored = await checkDatabase.db.select().from(investments);
        const storedByName = Object.fromEntries(stored.map((row) => [row.name, row]));
        const expectedByName = Object.fromEntries(
          Object.entries(SAMPLES).map(([name, { expected }]) => [
            name,
            { ...expected, balanceCents: 990_000 },
          ]),
        );
        expect(storedByName).toMatchObject({
          ...expectedByName,
          manual: { balanceCents: 990_000, appliedCents: null, indexer: null, dueDate: null },
        });
        const snapshots = await checkDatabase.db.select().from(investmentSnapshots);
        expect(snapshots).toHaveLength(Object.keys(SAMPLES).length);
        for (const snapshot of snapshots) {
          expect(snapshot).toMatchObject({
            date: '2026-12-19',
            balanceCents: 980_000,
            appliedCents: null,
            grossCents: null,
            unitPrice: null,
          });
        }
      } finally {
        await checkDatabase.pool.end();
        rmSync(previousFolder, { recursive: true, force: true });
        await database.db.execute(sql.raw(`drop database if exists ${REVIEW_CHECK_DATABASE}`));
      }
    });
  });
});
