import Fastify, { type FastifyInstance, LogController } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { DestinationStream } from 'pino';

import type { Database } from './db/database.js';
import { AccountsRepository } from './modules/accounts/accounts.repository.js';
import { accountsRoutes } from './modules/accounts/accounts.routes.js';
import { AccountsService } from './modules/accounts/accounts.service.js';
import { AlertChargesRepository } from './modules/alerts/alert-charges.repository.js';
import { createAlertsModule } from './modules/alerts/alerts.module.js';
import { alertsRoutes } from './modules/alerts/alerts.routes.js';
import { BudgetsRepository } from './modules/budgets/budgets.repository.js';
import { budgetsRoutes } from './modules/budgets/budgets.routes.js';
import { BudgetsService } from './modules/budgets/budgets.service.js';
import { createCategoriesModule } from './modules/categories/categories.module.js';
import { CategoriesRepository } from './modules/categories/categories.repository.js';
import { categoriesRoutes } from './modules/categories/categories.routes.js';
import { categoryRulesRoutes } from './modules/categories/category-rules.routes.js';
import type { CategorySeedService } from './modules/categories/category-seed.service.js';
import { pluggyCategoryMappingsRoutes } from './modules/categories/pluggy-category-mappings.routes.js';
import { ruleSuggestionsRoutes } from './modules/categories/rule-suggestions.routes.js';
import { categoryInsightsRoutes } from './modules/category-insights/category-insights.routes.js';
import { CategoryInsightsService } from './modules/category-insights/category-insights.service.js';
import { ConnectionsRepository } from './modules/connections/connections.repository.js';
import { connectionsRoutes } from './modules/connections/connections.routes.js';
import { ConnectionsService } from './modules/connections/connections.service.js';
import { CreditCardBillsRepository } from './modules/credit-card-bills/credit-card-bills.repository.js';
import { creditCardBillsRoutes } from './modules/credit-card-bills/credit-card-bills.routes.js';
import { CreditCardBillsService } from './modules/credit-card-bills/credit-card-bills.service.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { DataHealthRepository } from './modules/data-health/data-health.repository.js';
import { dataHealthRoutes } from './modules/data-health/data-health.routes.js';
import { DataHealthService } from './modules/data-health/data-health.service.js';
import { ExportsRepository } from './modules/exports/exports.repository.js';
import { exportsRoutes } from './modules/exports/exports.routes.js';
import { ExportsService } from './modules/exports/exports.service.js';
import { GoalsRepository } from './modules/goals/goals.repository.js';
import { goalsRoutes } from './modules/goals/goals.routes.js';
import { GoalsService } from './modules/goals/goals.service.js';
import { HealthRepository } from './modules/health/health.repository.js';
import { HEALTH_ROUTE, healthRoutes } from './modules/health/health.routes.js';
import { HealthService } from './modules/health/health.service.js';
import { InstallmentPurchasesRepository } from './modules/installment-purchases/installment-purchases.repository.js';
import { installmentPurchasesRoutes } from './modules/installment-purchases/installment-purchases.routes.js';
import { InstallmentPurchasesService } from './modules/installment-purchases/installment-purchases.service.js';
import { InvestmentsRepository } from './modules/investments/investments.repository.js';
import { investmentsRoutes } from './modules/investments/investments.routes.js';
import { InvestmentsService } from './modules/investments/investments.service.js';
import { BcbClient } from './modules/market-indices/bcb-client.js';
import { MarketIndicesRepository } from './modules/market-indices/market-indices.repository.js';
import { MarketIndicesService } from './modules/market-indices/market-indices.service.js';
import { NetWorthRepository } from './modules/net-worth/net-worth.repository.js';
import { netWorthRoutes } from './modules/net-worth/net-worth.routes.js';
import { NetWorthService } from './modules/net-worth/net-worth.service.js';
import { PlannedEntriesRepository } from './modules/planned-entries/planned-entries.repository.js';
import { plannedEntriesRoutes } from './modules/planned-entries/planned-entries.routes.js';
import { PlannedEntriesService } from './modules/planned-entries/planned-entries.service.js';
import { projectionRoutes } from './modules/projection/projection.routes.js';
import { ProjectionService } from './modules/projection/projection.service.js';
import { createPushModule } from './modules/push/push.module.js';
import { pushRoutes } from './modules/push/push.routes.js';
import type { PushSender } from './modules/push/push-sender.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { ReportsService } from './modules/reports/reports.service.js';
import type { PluggySdk } from './modules/sync/pluggy-sdk.js';
import { createSyncService } from './modules/sync/sync.module.js';
import { syncRoutes } from './modules/sync/sync.routes.js';
import type { SyncService } from './modules/sync/sync.service.js';
import { TagsRepository } from './modules/tags/tags.repository.js';
import { tagsRoutes } from './modules/tags/tags.routes.js';
import { TagsService } from './modules/tags/tags.service.js';
import { TransactionTotalsRepository } from './modules/transactions/transaction-totals.repository.js';
import { createTransactionsModule } from './modules/transactions/transactions.module.js';
import { transactionsRoutes } from './modules/transactions/transactions.routes.js';
import type { Config } from './shared/config.js';
import { registerErrorHandlers } from './shared/error-handler.js';
import { buildLoggerOptions } from './shared/logger.js';
import { registerRequestLog } from './shared/request-log.js';

export const API_PREFIX = '/api/v1';

export interface AppDependencies {
  readonly config: Config;
  readonly database: Database;
  readonly pluggySdk: PluggySdk;
  /** Busca os índices no Banco Central; os testes passam um falso e nunca chamam a API real. */
  readonly fetch: typeof globalThis.fetch;
  readonly logStream?: DestinationStream;
  /** Relógio da sincronização; os testes fixam a data das fixtures. */
  readonly now?: () => Date;
  /** Quem envia o push; os testes passam um falso. Sem ele, o `web-push` com as chaves do `.env`. */
  readonly pushSender?: PushSender;
}

export interface ValoraApp {
  readonly app: FastifyInstance;
  /** Exposto para o server.ts ligar o agendamento e fechar execuções interrompidas. */
  readonly syncService: SyncService;
  /** Exposto para o server.ts criar as categorias padrão depois das migrations. */
  readonly categorySeedService: CategorySeedService;
  /** Exposto para o server.ts criar a conta "Dinheiro" depois das migrations. */
  readonly accountsService: AccountsService;
}

export function buildApp(deps: AppDependencies): ValoraApp {
  const app = Fastify({
    logger: buildLoggerOptions(deps.config, deps.logStream),
    // A linha por requisição vem do registerRequestLog, sem os campos extras do padrão.
    logController: new LogController({ disableRequestLogging: true }),
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerRequestLog(app, { quietPath: `${API_PREFIX}${HEALTH_ROUTE}` });
  registerErrorHandlers(app);
  app.addHook('onClose', async () => {
    await deps.database.pool.end();
  });
  const { syncService, categorySeedService, accountsService } = registerModules(app, deps);
  return { app, syncService, categorySeedService, accountsService };
}

function registerModules(
  app: FastifyInstance,
  deps: AppDependencies,
): Pick<ValoraApp, 'syncService' | 'categorySeedService' | 'accountsService'> {
  const { database } = deps;
  const healthService = new HealthService(new HealthRepository(database.db));
  const now = deps.now ?? (() => new Date());
  const push = createPushModule({
    config: deps.config,
    database,
    logger: app.log,
    now,
    sender: deps.pushSender,
  });
  const alerts = createAlertsModule({
    database,
    logger: app.log,
    now,
    pushNotifier: push.pushNotifier,
  });
  const connectionsService = new ConnectionsService(
    new ConnectionsRepository(database.db),
    deps.config.pluggyItemIds,
    alerts.connectionAlertRefresher,
  );
  const marketIndicesService = new MarketIndicesService({
    client: new BcbClient({ fetch: deps.fetch }),
    repository: new MarketIndicesRepository(database.db),
    logger: app.log,
    now,
  });
  const investmentsService = new InvestmentsService({
    repository: new InvestmentsRepository(database.db),
    marketIndices: marketIndicesService,
    now,
  });
  const syncService = createSyncService({
    config: deps.config,
    database,
    pluggySdk: deps.pluggySdk,
    alerts: alerts.evaluator,
    manualInvestments: investmentsService,
    marketIndices: marketIndicesService,
    reviewInboxNotifier: push.pushNotifier,
    logger: app.log,
    now,
  });
  app.register(healthRoutes(healthService), { prefix: API_PREFIX });
  app.register(connectionsRoutes(connectionsService), { prefix: API_PREFIX });
  app.register(syncRoutes(syncService), { prefix: API_PREFIX });
  app.register(alertsRoutes(alerts.alertsService), { prefix: API_PREFIX });
  app.register(pushRoutes(push.pushService), { prefix: API_PREFIX });
  const dataHealthService = new DataHealthService({
    repository: new DataHealthRepository(database.db),
    connections: new ConnectionsRepository(database.db),
    now,
  });
  app.register(dataHealthRoutes(dataHealthService), { prefix: API_PREFIX });
  const exportsService = new ExportsService({
    repository: new ExportsRepository(database.db),
    now,
  });
  app.register(exportsRoutes(exportsService), { prefix: API_PREFIX });
  const categories = createCategoriesModule(database);
  app.register(categoriesRoutes(categories.categoriesService), { prefix: API_PREFIX });
  app.register(categoryRulesRoutes(categories.categoryRulesService), { prefix: API_PREFIX });
  app.register(ruleSuggestionsRoutes(categories.ruleSuggestionsService), { prefix: API_PREFIX });
  app.register(pluggyCategoryMappingsRoutes(categories.pluggyCategoryMappingsService), {
    prefix: API_PREFIX,
  });
  const installmentPurchasesRepository = new InstallmentPurchasesRepository(database.db);
  const creditCardBillsService = new CreditCardBillsService({
    repository: new CreditCardBillsRepository(database.db),
    installments: installmentPurchasesRepository,
    now,
  });
  app.register(creditCardBillsRoutes(creditCardBillsService), { prefix: API_PREFIX });
  const accountsService = new AccountsService(
    new AccountsRepository(database.db),
    creditCardBillsService,
  );
  app.register(accountsRoutes(accountsService), { prefix: API_PREFIX });
  const installmentPurchasesService = new InstallmentPurchasesService({
    repository: installmentPurchasesRepository,
    bills: creditCardBillsService,
    now,
  });
  app.register(installmentPurchasesRoutes(installmentPurchasesService), { prefix: API_PREFIX });
  app.register(investmentsRoutes(investmentsService), { prefix: API_PREFIX });
  const netWorthRepository = new NetWorthRepository(database.db);
  const netWorthService = new NetWorthService({
    netWorth: netWorthRepository,
    accounts: accountsService,
    investments: investmentsService,
    now,
  });
  app.register(netWorthRoutes(netWorthService), { prefix: API_PREFIX });
  const budgetsService = new BudgetsService({
    budgets: new BudgetsRepository(database.db),
    categories: new CategoriesRepository(database.db),
    budgetAlerts: alerts.budgetAlertRefresher,
    now,
  });
  app.register(budgetsRoutes(budgetsService), { prefix: API_PREFIX });
  const plannedEntriesService = new PlannedEntriesService({
    entries: new PlannedEntriesRepository(database.db),
    categories: new CategoriesRepository(database.db),
    now,
  });
  app.register(plannedEntriesRoutes(plannedEntriesService), { prefix: API_PREFIX });
  const goalsService = new GoalsService({ goals: new GoalsRepository(database.db), now });
  app.register(goalsRoutes(goalsService), { prefix: API_PREFIX });
  const projectionService = new ProjectionService({
    accounts: accountsService,
    plannedEntries: plannedEntriesService,
    creditCardBills: creditCardBillsService,
    now,
  });
  app.register(projectionRoutes(projectionService), { prefix: API_PREFIX });
  const transactions = createTransactionsModule({
    database,
    categoryRulesService: categories.categoryRulesService,
    ruleSuggestionsService: categories.ruleSuggestionsService,
    budgetAlerts: alerts.budgetAlertRefresher,
    installmentPurchases: installmentPurchasesService,
    now,
  });
  app.register(transactionsRoutes(transactions), { prefix: API_PREFIX });
  app.register(tagsRoutes(new TagsService(new TagsRepository(database.db))), {
    prefix: API_PREFIX,
  });
  const transactionTotals = new TransactionTotalsRepository(database.db);
  const dashboardService = new DashboardService({
    snapshots: netWorthRepository,
    totals: transactionTotals,
    accounts: accountsService,
    budgets: budgetsService,
    transactions: transactions.transactionsService,
    reviews: transactions.reviewService,
    projection: projectionService,
    goals: goalsService,
    netWorth: netWorthService,
    now,
  });
  app.register(dashboardRoutes(dashboardService), { prefix: API_PREFIX });
  app.register(
    reportsRoutes(
      new ReportsService({ totals: transactionTotals, tags: new TagsRepository(database.db), now }),
    ),
    {
      prefix: API_PREFIX,
    },
  );
  app.register(
    categoryInsightsRoutes(
      new CategoryInsightsService({
        totals: transactionTotals,
        budgets: new BudgetsRepository(database.db),
        charges: new AlertChargesRepository(database.db),
        now,
      }),
    ),
    { prefix: API_PREFIX },
  );
  return { syncService, categorySeedService: categories.categorySeedService, accountsService };
}
