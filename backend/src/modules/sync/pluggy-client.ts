import type { z } from 'zod';

import { toSaoPauloDate } from '../../shared/dates.js';
import { normalizeDescription } from '../../shared/text.js';
import {
  type InvestmentsCollection,
  investmentsCollectionOf,
  type ItemConnectionState,
  mapItemStatus,
} from './item-status.js';
import {
  type PluggyAccount,
  pluggyAccountSchema,
  type PluggyCreditCardBill,
  pluggyCreditCardBillSchema,
  type PluggyInvestment,
  pluggyInvestmentSchema,
  pluggyItemSchema,
  pluggyListSchema,
  pluggyPageSchema,
  type PluggyTransaction,
  pluggyTransactionSchema,
} from './pluggy.schemas.js';
import { normalizeAmount, toAccountType, toCents, toLastDigits } from './pluggy-normalization.js';
import type { PluggySdk } from './pluggy-sdk.js';
import type {
  InvestmentReturnFields,
  SyncedAccount,
  SyncedCreditCardBill,
  SyncedInvestment,
  SyncedTransaction,
  TransactionWindow,
} from './sync.types.js';

// O conector MeuPluggy é igual para todos os bancos: nome e logo dele não identificam a instituição.
const MEU_PLUGGY_CONNECTOR_ID = 200;
const MAX_INVESTMENT_PAGES = 100;
const MAX_BILL_PAGES = 20;
const MS_PER_DAY = 86_400_000;

export class PluggyResponseError extends Error {
  // Só os caminhos dos campos: a resposta tem valores e descrições.
  constructor(resource: string, issuePaths: readonly string[]) {
    super(`Resposta inválida do Pluggy em ${resource} (campos: ${issuePaths.join(', ')})`);
    this.name = 'PluggyResponseError';
  }
}

export interface PluggyItemOverview {
  readonly connection: ItemConnectionState;
  /** Só com coleta completa o investimento que sumiu da resposta é zerado. */
  readonly investmentsCollection: InvestmentsCollection;
  readonly connectorName: string;
  readonly institutionLogoUrl: string | null;
  /** Nulo quando o Pluggy não informa o vencimento do consentimento. */
  readonly consentExpiresAt: Date | null;
}

export interface PluggyAccountList {
  /** Nome da primeira conta do tipo BANK, que no MeuPluggy é o nome do banco. */
  readonly institutionName: string | null;
  readonly accounts: readonly SyncedAccount[];
}

function parseOrThrow<T>(schema: z.ZodType<T>, payload: unknown, resource: string): T {
  const parsed = schema.safeParse(payload);
  if (parsed.success) return parsed.data;
  const issuePaths = parsed.error.issues.map((issue) => issue.path.join('.') || '(raiz)');
  throw new PluggyResponseError(resource, [...new Set(issuePaths)]);
}

function optionalCents(amount: number | null | undefined): number | null {
  return amount === null || amount === undefined ? null : toCents(amount);
}

function toSyncedAccount(account: PluggyAccount, raw: unknown): SyncedAccount {
  return {
    pluggyAccountId: account.id,
    type: toAccountType(account.type, account.subtype),
    name: (account.marketingName ?? account.name).trim(),
    numberLastDigits: toLastDigits(account.number),
    balanceCents: toCents(account.balance),
    creditLimitCents: optionalCents(account.creditData?.creditLimit),
    availableLimitCents: optionalCents(account.creditData?.availableCreditLimit),
    raw,
  };
}

// A mesma compra vem ora só com o dia (meia-noite UTC), ora com a hora, até em parcelas diferentes
// dela. Só com o dia, vale o dia escrito: em São Paulo ele viraria o anterior e separaria as parcelas.
// A compra e o vencimento dos investimentos seguem a mesma regra.
function toLocalDay(instant: Date | null | undefined): string | null {
  if (!instant) return null;
  const isDayOnly = instant.getTime() % MS_PER_DAY === 0;
  return isDayOnly ? toCalendarDate(instant) : toSaoPauloDate(instant);
}

function toSyncedTransaction(transaction: PluggyTransaction, raw: unknown): SyncedTransaction {
  const amountInReais = transaction.amountInAccountCurrency ?? transaction.amount;
  return {
    pluggyTransactionId: transaction.id,
    date: toSaoPauloDate(transaction.date),
    description: transaction.description,
    descriptionNormalized: normalizeDescription(transaction.description),
    amountCents: normalizeAmount(amountInReais, transaction.type),
    status: transaction.status === 'PENDING' ? 'pending' : 'posted',
    pluggyCategory: transaction.category ?? null,
    installmentNumber: transaction.creditCardMetadata?.installmentNumber ?? null,
    installmentTotal: transaction.creditCardMetadata?.totalInstallments ?? null,
    purchaseDate: toLocalDay(transaction.creditCardMetadata?.purchaseDate),
    raw,
  };
}

// Zero em `amountOriginal`, `rate` e `fixedAnnualRate` é como o banco diz que o título não tem o dado.
function toReturnFields(investment: PluggyInvestment): InvestmentReturnFields {
  const appliedCents = optionalCents(investment.amountOriginal) ?? 0;
  return {
    appliedCents: appliedCents > 0 ? appliedCents : null,
    grossCents: optionalCents(investment.amount),
    incomeTaxCents: optionalCents(investment.taxes),
    iofCents: optionalCents(investment.taxes2),
    indexer: investment.rate === 0 ? null : investment.rateType || null,
    indexerPercent: investment.rate || null,
    fixedAnnualPercent: investment.fixedAnnualRate || null,
    lastTwelveMonthsPercent: investment.lastTwelveMonthsRate ?? null,
    purchaseDate: toLocalDay(investment.purchaseDate),
    dueDate: toLocalDay(investment.dueDate),
    issuerName: investment.issuer?.trim() || null,
    paysCoupon: investment.couponPayment?.hasCoupon ?? null,
  };
}

function toSyncedInvestment(investment: PluggyInvestment, raw: unknown): SyncedInvestment {
  return {
    pluggyInvestmentId: investment.id,
    name: investment.name.trim(),
    type: investment.type,
    subtype: investment.subtype ?? null,
    balanceCents: toCents(investment.balance),
    ...toReturnFields(investment),
    unitPrice: investment.value ?? null,
    raw,
  };
}

// Vencimento e fechamento são datas de calendário: o MeuPluggy as manda à meia-noite UTC
// (`2026-10-10T00:00:00.000Z`), e em São Paulo isso seria o dia anterior. Vale o dia em UTC.
function toCalendarDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Há conector que anexa à fatura nova o pagamento da anterior. O que foi pago até o fechamento não é
// desta fatura: abatê-lo mostraria um resto que não existe. Sem uma das datas, o pagamento conta.
function paymentsOfBill({ payments, billClosingDate }: PluggyCreditCardBill) {
  if (!payments || !billClosingDate) return payments ?? [];
  const closingDate = toCalendarDate(billClosingDate);
  return payments.filter(
    ({ paymentDate }) => !paymentDate || toCalendarDate(paymentDate) > closingDate,
  );
}

function toSyncedCreditCardBill(bill: PluggyCreditCardBill, raw: unknown): SyncedCreditCardBill {
  const paidInReais = paymentsOfBill(bill).reduce((sum, payment) => sum + payment.amount, 0);
  return {
    pluggyBillId: bill.id,
    dueDate: toCalendarDate(bill.dueDate),
    closingDate: bill.billClosingDate ? toCalendarDate(bill.billClosingDate) : null,
    totalCents: toCents(bill.totalAmount),
    minimumPaymentCents:
      bill.minimumPaymentAmount === null || bill.minimumPaymentAmount === undefined
        ? null
        : toCents(bill.minimumPaymentAmount),
    paidCents: toCents(paidInReais),
    raw,
  };
}

/** Único ponto de contato com o Pluggy. Valida as respostas e devolve tipos do Valora. */
export class PluggyClient {
  constructor(
    private readonly sdk: PluggySdk,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getItem(itemId: string): Promise<PluggyItemOverview> {
    const item = parseOrThrow(pluggyItemSchema, await this.sdk.fetchItem(itemId), 'item');
    const isMeuPluggy = item.connector.id === MEU_PLUGGY_CONNECTOR_ID;
    const consentExpiresAt = item.consentExpiresAt ?? null;
    const connection = mapItemStatus(
      { status: item.status, errorCode: item.error?.code ?? null, consentExpiresAt },
      this.now(),
    );
    const investmentsCollection = investmentsCollectionOf({
      status: item.status,
      executionStatus: item.executionStatus ?? null,
      statusDetail: item.statusDetail ?? null,
    });
    return {
      connection,
      investmentsCollection,
      connectorName: item.connector.name,
      institutionLogoUrl: isMeuPluggy ? null : (item.connector.imageUrl ?? null),
      consentExpiresAt,
    };
  }

  async listAccounts(itemId: string): Promise<PluggyAccountList> {
    const page = parseOrThrow(pluggyPageSchema, await this.sdk.fetchAccounts(itemId), 'contas');
    const accounts = page.results.map((raw) => ({
      raw,
      account: parseOrThrow(pluggyAccountSchema, raw, 'contas'),
    }));
    const bankAccount = accounts.find(({ account }) => account.type === 'BANK');
    return {
      institutionName: bankAccount ? bankAccount.account.name.trim() || null : null,
      accounts: accounts.map(({ account, raw }) => toSyncedAccount(account, raw)),
    };
  }

  async listTransactions(
    pluggyAccountId: string,
    window: TransactionWindow,
  ): Promise<SyncedTransaction[]> {
    const response = await this.sdk.fetchAllTransactions(pluggyAccountId, window);
    const rawTransactions = parseOrThrow(pluggyListSchema, response, 'transações');
    return rawTransactions.map((raw) =>
      toSyncedTransaction(parseOrThrow(pluggyTransactionSchema, raw, 'transações'), raw),
    );
  }

  async listCreditCardBills(pluggyAccountId: string): Promise<SyncedCreditCardBill[]> {
    const bills: SyncedCreditCardBill[] = [];
    for (let pageNumber = 1; pageNumber <= MAX_BILL_PAGES; pageNumber += 1) {
      const response = await this.sdk.fetchCreditCardBillsPage(pluggyAccountId, pageNumber);
      const page = parseOrThrow(pluggyPageSchema, response, 'faturas');
      for (const raw of page.results) {
        bills.push(
          toSyncedCreditCardBill(parseOrThrow(pluggyCreditCardBillSchema, raw, 'faturas'), raw),
        );
      }
      if (pageNumber >= (page.totalPages ?? pageNumber)) break;
    }
    return bills;
  }

  async listInvestments(itemId: string): Promise<SyncedInvestment[]> {
    const investments: SyncedInvestment[] = [];
    for (let pageNumber = 1; pageNumber <= MAX_INVESTMENT_PAGES; pageNumber += 1) {
      const response = await this.sdk.fetchInvestmentsPage(itemId, pageNumber);
      const page = parseOrThrow(pluggyPageSchema, response, 'investimentos');
      for (const raw of page.results) {
        const investment = parseOrThrow(pluggyInvestmentSchema, raw, 'investimentos');
        investments.push(toSyncedInvestment(investment, raw));
      }
      if (pageNumber >= (page.totalPages ?? pageNumber)) break;
    }
    return investments;
  }
}
