import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { centsSchema } from '../../shared/money.js';
import type { InstallmentCard } from './installment-purchases.repository.js';
import type {
  InstallmentPurchasesService,
  PurchaseRecord,
  PurchasesSummary,
} from './installment-purchases.service.js';

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;

const isoDateSchema = z.iso.date();
const accountIdSchema = z.uuid().optional();

const listQuerySchema = z.object({
  status: z.enum(['active', 'finished']).default('active'),
  accountId: accountIdSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

const summaryQuerySchema = z.object({ accountId: accountIdSchema });
const purchaseParamsSchema = z.object({ id: z.uuid() });

const cardResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  lastDigits: z.string().nullable(),
  brandId: z.string().nullable(),
});

const purchaseResponseSchema = z.object({
  id: z.uuid(),
  description: z.string(),
  card: cardResponseSchema,
  merchantBrandId: z.string().nullable(),
  category: z
    .object({
      id: z.uuid(),
      name: z.string(),
      icon: z.string(),
      kind: z.enum(['expense', 'income', 'transfer']),
    })
    .nullable(),
  status: z.enum(['active', 'finished']),
  purchaseDate: isoDateSchema,
  installmentCents: centsSchema,
  totalCents: centsSchema,
  paidCents: centsSchema,
  remainingCents: centsSchema,
  paidCount: z.int(),
  currentNumber: z.int(),
  installmentTotal: z.int(),
  lastMonth: isoDateSchema,
});

const purchaseDetailResponseSchema = purchaseResponseSchema.extend({
  installments: z.array(
    z.object({
      number: z.int(),
      amountCents: centsSchema,
      status: z.enum(['received', 'projected', 'before_history']),
      isPaid: z.boolean(),
      billMonth: isoDateSchema.nullable(),
      isEstimated: z.boolean(),
      date: isoDateSchema.nullable(),
      transactionId: z.uuid().nullable(),
    }),
  ),
});

const purchaseListResponseSchema = z.object({
  items: z.array(purchaseResponseSchema),
  pagination: z.object({ page: z.int(), limit: z.int(), total: z.int() }),
});

const summaryResponseSchema = z.object({
  months: z.array(z.object({ month: isoDateSchema, totalCents: centsSchema })),
  remainingCents: centsSchema,
  activeCount: z.int(),
  lastMonth: isoDateSchema.nullable(),
  cards: z.array(
    cardResponseSchema.extend({
      remainingCents: centsSchema,
      creditLimitCents: centsSchema.nullable(),
      limitPercent: z.number().nullable(),
    }),
  ),
});

function toCardResponse(card: InstallmentCard): z.infer<typeof cardResponseSchema> {
  return { id: card.id, name: card.name, lastDigits: card.lastDigits, brandId: card.brandId };
}

// DTO explícito, com a descrição e a categoria da parcela atual: o `raw` do Pluggy nunca sai da API.
function toPurchaseResponse(record: PurchaseRecord): z.infer<typeof purchaseResponseSchema> {
  const { latest } = record.purchase;
  return {
    id: record.id,
    description: latest.description,
    card: toCardResponse(latest.card),
    merchantBrandId: latest.merchantBrandId,
    category: latest.category,
    status: record.status,
    purchaseDate: record.purchaseDate,
    installmentCents: record.installmentCents,
    totalCents: record.totalCents,
    paidCents: record.paidCents,
    remainingCents: record.remainingCents,
    paidCount: record.paidCount,
    currentNumber: record.currentNumber,
    installmentTotal: record.installmentTotal,
    lastMonth: record.lastMonth,
  };
}

function toSummaryResponse(summary: PurchasesSummary): z.infer<typeof summaryResponseSchema> {
  return {
    months: summary.months.map(({ month, totalCents }) => ({ month, totalCents })),
    remainingCents: summary.remainingCents,
    activeCount: summary.activeCount,
    lastMonth: summary.lastMonth,
    cards: summary.cards.map(({ card, remainingCents, creditLimitCents, limitPercent }) => ({
      ...toCardResponse(card),
      remainingCents,
      creditLimitCents,
      limitPercent,
    })),
  };
}

export function installmentPurchasesRoutes(
  service: InstallmentPurchasesService,
): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/installment-purchases',
      { schema: { querystring: listQuerySchema, response: { 200: purchaseListResponseSchema } } },
      async (request) => {
        const { page, limit } = request.query;
        const { items, total } = await service.list(request.query);
        return { items: items.map(toPurchaseResponse), pagination: { page, limit, total } };
      },
    );

    // Sem paginação: no máximo 12 meses e poucos cartões (decisão em docs/03-arquitetura.md).
    app.get(
      '/installment-purchases/summary',
      { schema: { querystring: summaryQuerySchema, response: { 200: summaryResponseSchema } } },
      async (request) => toSummaryResponse(await service.summary(request.query.accountId)),
    );

    app.get(
      '/installment-purchases/:id',
      {
        schema: { params: purchaseParamsSchema, response: { 200: purchaseDetailResponseSchema } },
      },
      async (request) => {
        const record = await service.get(request.params.id);
        return { ...toPurchaseResponse(record), installments: [...record.installments] };
      },
    );
  };
}
