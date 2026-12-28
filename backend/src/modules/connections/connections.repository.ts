import { and, asc, count, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { DbExecutor } from '../../db/database.js';
import { accounts, connections, investments } from '../../db/schema.js';
import { APP_TIMEZONE } from '../../shared/timezone.js';
import { connectionIsActive } from './active-connection.js';

/** Única lista de status de conexão do backend: o repository, as rotas e as contas usam esta. */
export const CONNECTION_STATUSES = [
  'ok',
  'syncing',
  'error',
  'consent_expired',
  'item_not_found',
] as const;
const connectionStatusSchema = z.enum(CONNECTION_STATUSES);
const accountTypeSchema = z.enum(['checking', 'savings', 'credit_card', 'cash']);

export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

export interface ConnectionRecord {
  readonly id: string;
  readonly pluggyItemId: string;
  readonly institutionName: string;
  readonly institutionLogoUrl: string | null;
  readonly status: ConnectionStatus;
  readonly statusDetail: string | null;
  readonly lastSyncedAt: Date | null;
  /** Nulo = banco ativo. */
  readonly archivedAt: Date | null;
  /** Nulo quando o Pluggy não informou o vencimento na última leitura do item. */
  readonly consentExpiresAt: Date | null;
}

export interface ConnectionAccountSummary {
  readonly id: string;
  readonly name: string;
  readonly type: z.infer<typeof accountTypeSchema>;
  readonly lastDigits: string | null;
}

export interface ConnectionWithAccounts extends ConnectionRecord {
  readonly accounts: readonly ConnectionAccountSummary[];
  /** Posições com saldo: as zeradas ficam fora, como na tela de Investimentos. */
  readonly investmentsCount: number;
}

export interface ConnectionStatusUpdate {
  readonly status: ConnectionStatus;
  readonly statusDetail: string | null;
}

export interface ConnectionSyncUpdate {
  readonly institutionName: string;
  readonly institutionLogoUrl: string | null;
  readonly syncedAt: Date;
}

function toRecord(row: typeof connections.$inferSelect): ConnectionRecord {
  return {
    id: row.id,
    pluggyItemId: row.pluggyItemId,
    institutionName: row.institutionName,
    institutionLogoUrl: row.institutionLogoUrl,
    status: connectionStatusSchema.parse(row.status),
    statusDetail: row.statusDetail,
    lastSyncedAt: row.lastSyncedAt,
    archivedAt: row.archivedAt,
    consentExpiresAt: row.consentExpiresAt,
  };
}

export class ConnectionsRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Cria a conexão do item se ela ainda não existe e devolve a linha atual. */
  async ensure(pluggyItemId: string, placeholderName: string): Promise<ConnectionRecord> {
    await this.db
      .insert(connections)
      .values({ pluggyItemId, institutionName: placeholderName })
      .onConflictDoNothing({ target: connections.pluggyItemId });
    const [row] = await this.db
      .select()
      .from(connections)
      .where(eq(connections.pluggyItemId, pluggyItemId));
    if (!row) throw new Error(`Conexão do item ${pluggyItemId} sumiu logo depois de ser criada`);
    return toRecord(row);
  }

  async updateStatus(connectionId: string, update: ConnectionStatusUpdate): Promise<void> {
    await this.db
      .update(connections)
      .set({ status: update.status, statusDetail: update.statusDetail, updatedAt: new Date() })
      .where(eq(connections.id, connectionId));
  }

  async updateConsentExpiry(connectionId: string, consentExpiresAt: Date | null): Promise<void> {
    await this.db
      .update(connections)
      .set({ consentExpiresAt, updatedAt: new Date() })
      .where(eq(connections.id, connectionId));
  }

  /** Marca o dia dos valores mantidos. Se o banco já está marcado, a primeira data continua. */
  async holdInvestments(connectionId: string, valuesDate: string): Promise<void> {
    await this.db
      .update(connections)
      .set({
        investmentsHeldFrom: sql`coalesce(${connections.investmentsHeldFrom}, ${valuesDate}::date)`,
        updatedAt: new Date(),
      })
      .where(eq(connections.id, connectionId));
  }

  async releaseInvestments(connectionId: string): Promise<void> {
    await this.db
      .update(connections)
      .set({ investmentsHeldFrom: null, updatedAt: new Date() })
      .where(and(eq(connections.id, connectionId), isNotNull(connections.investmentsHeldFrom)));
  }

  async markSynced(connectionId: string, update: ConnectionSyncUpdate): Promise<void> {
    await this.db
      .update(connections)
      .set({
        institutionName: update.institutionName,
        institutionLogoUrl: update.institutionLogoUrl,
        lastSyncedAt: update.syncedAt,
        updatedAt: update.syncedAt,
      })
      .where(eq(connections.id, connectionId));
  }

  /**
   * Dos `pluggyItemIds`, os que não precisam ser lidos de novo hoje: sincronizados com sucesso no dia
   * `today` (em São Paulo) ou arquivados. Id sem conexão nunca está aqui.
   */
  async findUpToDateItemIds(pluggyItemIds: readonly string[], today: string): Promise<string[]> {
    if (pluggyItemIds.length === 0) return [];
    const syncedOnDay = sql`(${connections.lastSyncedAt} at time zone ${APP_TIMEZONE})::date`;
    const rows = await this.db
      .select({ pluggyItemId: connections.pluggyItemId })
      .from(connections)
      .where(
        and(
          inArray(connections.pluggyItemId, [...pluggyItemIds]),
          or(isNotNull(connections.archivedAt), eq(syncedOnDay, today)),
        ),
      );
    return rows.map(({ pluggyItemId }) => pluggyItemId);
  }

  /** Só os bancos ativos (não arquivados). É o que o avaliador de alertas olha. */
  async findActive(): Promise<ConnectionRecord[]> {
    const rows = await this.db
      .select()
      .from(connections)
      .where(connectionIsActive)
      .orderBy(asc(connections.institutionName), asc(connections.createdAt));
    return rows.map(toRecord);
  }

  async findById(connectionId: string): Promise<ConnectionRecord | null> {
    const [row] = await this.db.select().from(connections).where(eq(connections.id, connectionId));
    return row ? toRecord(row) : null;
  }

  /** Os bancos ativos (ou, com `isArchived`, os arquivados), cada um com as contas dele. */
  async findWithAccounts({
    isArchived,
  }: {
    isArchived: boolean;
  }): Promise<ConnectionWithAccounts[]> {
    const rows = await this.db
      .select()
      .from(connections)
      .where(isArchived ? isNotNull(connections.archivedAt) : connectionIsActive)
      .orderBy(asc(connections.institutionName), asc(connections.createdAt));
    if (rows.length === 0) return [];
    const accountRows = await this.db
      .select({
        id: accounts.id,
        connectionId: accounts.connectionId,
        name: accounts.name,
        type: accounts.type,
        lastDigits: accounts.numberLastDigits,
      })
      .from(accounts)
      .where(isNotNull(accounts.connectionId))
      .orderBy(asc(accounts.name));
    const investmentCounts = await this.countOpenInvestmentsByConnection();
    return rows.map((row) => ({
      ...toRecord(row),
      investmentsCount: investmentCounts.get(row.id) ?? 0,
      accounts: accountRows
        .filter((account) => account.connectionId === row.id)
        .map((account) => ({
          id: account.id,
          name: account.name,
          type: accountTypeSchema.parse(account.type),
          lastDigits: account.lastDigits,
        })),
    }));
  }

  private async countOpenInvestmentsByConnection(): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ connectionId: investments.connectionId, total: count() })
      .from(investments)
      .where(and(isNotNull(investments.connectionId), ne(investments.balanceCents, 0)))
      .groupBy(investments.connectionId);
    return new Map(rows.map(({ connectionId, total }) => [connectionId ?? '', total]));
  }

  /** Arquivar mantém a primeira data (repetir não muda nada); reativar limpa a data. Nada é apagado. */
  async setArchived(connectionId: string, isArchived: boolean): Promise<ConnectionRecord | null> {
    const [row] = await this.db
      .update(connections)
      .set({
        archivedAt: isArchived ? sql`coalesce(${connections.archivedAt}, now())` : null,
        updatedAt: new Date(),
      })
      .where(eq(connections.id, connectionId))
      .returning();
    return row ? toRecord(row) : null;
  }
}
