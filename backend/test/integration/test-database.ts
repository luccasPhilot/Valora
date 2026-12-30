import { sql } from 'drizzle-orm';
import { inject } from 'vitest';

import { createDatabase, type Database } from '../../src/db/database.js';

export function connectTestDatabase(): Database {
  return createDatabase(inject('databaseUrl'));
}

// Cada teste começa com as tabelas vazias.
export async function truncateAllTables({ db }: Database): Promise<void> {
  await db.execute(sql`
    truncate table
      alerts, push_subscriptions, balance_snapshots, dismissed_rule_suggestions, investment_snapshots, market_indices, category_rules, pluggy_category_mappings,
      budgets, credit_card_bills, goal_contributions, goals, planned_entry_occurrences, planned_entries, transactions, tags, investments, accounts, categories, connections, sync_runs
    restart identity cascade
  `);
}
