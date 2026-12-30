import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { centsSchema } from '../../shared/money.js';
import { investmentSourceSchema } from './investment-groups.js';
import type { ManualInvestmentRecord } from './investments.repository.js';
import type { InvestmentsService } from './investments.service.js';

const MAX_TEXT_LENGTH = 60;
const MANUAL_INVESTMENT_TYPES = [
  'FIXED_INCOME',
  'MUTUAL_FUND',
  'EQUITY',
  'ETF',
  'CRYPTO',
  'OTHER',
] as const;
const PERCENT_STEP = 0.01;
const MAX_INDEXER_PERCENT = 500;
const MAX_FIXED_ANNUAL_PERCENT = 100;

const investmentParamsSchema = z.object({ id: z.uuid() });

const connectionParamsSchema = z.object({ id: z.uuid() });

const textSchema = z.string().trim().min(1).max(MAX_TEXT_LENGTH);

// `abort`: sem ele, o Zod aponta um percentual fora do limite em `contractedRate.indexerPercent`, e
// quem chama a API procura o erro em `contractedRate`.
function percentUpTo(maxPercent: number) {
  return z
    .number()
    .positive({ abort: true })
    .max(maxPercent, { abort: true })
    .multipleOf(PERCENT_STEP, { abort: true });
}

/** Os quatro formatos de taxa de uma posição manual; "110% do CDI + 2%" não é um deles. */
const manualRateSchema = z.union(
  [
    z.object({
      indexer: z.literal('CDI'),
      indexerPercent: percentUpTo(MAX_INDEXER_PERCENT),
      fixedAnnualPercent: z.null(),
    }),
    z.object({
      indexer: z.enum(['CDI', 'IPCA']),
      indexerPercent: z.literal(100),
      fixedAnnualPercent: percentUpTo(MAX_FIXED_ANNUAL_PERCENT),
    }),
    z.object({
      indexer: z.null(),
      indexerPercent: z.null(),
      fixedAnnualPercent: percentUpTo(MAX_FIXED_ANNUAL_PERCENT),
    }),
  ],
  { error: 'Use "% do CDI", "CDI +", "IPCA +" ou prefixada, com até duas casas decimais' },
);

const createInvestmentBodySchema = z.object({
  name: textSchema,
  institutionName: textSchema,
  type: z.enum(MANUAL_INVESTMENT_TYPES),
  balanceCents: centsSchema.positive({ error: 'O valor deve ser maior que zero' }),
  appliedCents: centsSchema
    .positive({ error: 'O valor aplicado deve ser maior que zero' })
    .nullish(),
  contractedRate: manualRateSchema.nullish(),
  dueDate: z.iso.date({ error: 'Data de vencimento inválida' }).nullish(),
});

// Edição parcial; o valor pode ir a zero (posição encerrada).
const updateInvestmentBodySchema = createInvestmentBodySchema
  .partial()
  .extend({
    balanceCents: centsSchema.nonnegative({ error: 'O valor não pode ser negativo' }).optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Informe ao menos um campo para alterar',
  });

const contractedRateSchema = z.object({
  indexer: z.string().nullable(),
  indexerPercent: z.number().nullable(),
  fixedAnnualPercent: z.number().nullable(),
});

const gainSchema = z.object({ cents: centsSchema, percent: z.number() });

const investmentItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  subtype: z.string().nullable(),
  balanceCents: centsSchema,
  percent: z.number(),
  institutionName: z.string(),
  source: investmentSourceSchema,
  balanceUpdatedOn: z.string().nullable(),
  contractedRate: contractedRateSchema.nullable(),
  annualRatePercent: z.number().nullable(),
  lastTwelveMonths: z.object({ percent: z.number(), cdiPercent: z.number().nullable() }).nullable(),
  appliedCents: centsSchema.nullable(),
  gain: gainSchema.nullable(),
  grossCents: centsSchema.nullable(),
  incomeTaxCents: centsSchema.nullable(),
  iofCents: centsSchema.nullable(),
  purchaseDate: z.iso.date().nullable(),
  dueDate: z.iso.date().nullable(),
  issuerName: z.string().nullable(),
  paysCoupon: z.boolean().nullable(),
});

const investmentsResponseSchema = z.object({
  totals: z.object({
    totalCents: centsSchema,
    positionsCount: z.int(),
    closedCount: z.int(),
    annualRate: z
      .object({
        percent: z.number(),
        cdiPercent: z.number().nullable(),
        coveragePercent: z.number(),
      })
      .nullable(),
    gain: gainSchema.extend({ coveragePercent: z.number() }).nullable(),
  }),
  marketRates: z.object({
    cdi: z.object({ annualPercent: z.number(), date: z.iso.date() }).nullable(),
    ipca: z.object({ twelveMonthsPercent: z.number(), month: z.string() }).nullable(),
  }),
  groups: z.array(
    z.object({
      type: z.string(),
      totalCents: centsSchema,
      percent: z.number(),
      items: z.array(investmentItemSchema),
    }),
  ),
  heldConnections: z.array(
    z.object({
      connectionId: z.uuid(),
      institutionName: z.string(),
      positionsCount: z.int().positive(),
      valuesDate: z.iso.date(),
    }),
  ),
});

const manualInvestmentResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  institutionName: z.string(),
  type: z.string(),
  balanceCents: centsSchema,
  source: z.literal('manual'),
  balanceUpdatedOn: z.string().nullable(),
  appliedCents: centsSchema.nullable(),
  contractedRate: contractedRateSchema.nullable(),
  dueDate: z.iso.date().nullable(),
});

function toManualInvestmentResponse(
  investment: ManualInvestmentRecord,
): z.infer<typeof manualInvestmentResponseSchema> {
  return {
    id: investment.id,
    name: investment.name,
    institutionName: investment.institutionName,
    type: investment.type,
    balanceCents: investment.balanceCents,
    source: 'manual',
    balanceUpdatedOn: investment.balanceUpdatedOn,
    appliedCents: investment.appliedCents,
    contractedRate: investment.contractedRate,
    dueDate: investment.dueDate,
  };
}

export function investmentsRoutes(service: InvestmentsService): FastifyPluginAsyncZod {
  return async (app) => {
    // O schema de resposta é a lista branca do DTO: `raw` e o id do Pluggy nunca saem.
    app.get(
      '/investments',
      { schema: { response: { 200: investmentsResponseSchema } } },
      async () => service.view(),
    );

    app.post(
      '/investments',
      {
        schema: {
          body: createInvestmentBodySchema,
          response: { 201: manualInvestmentResponseSchema },
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(toManualInvestmentResponse(await service.createManual(request.body))),
    );

    app.post(
      '/connections/:id/investments-redemption',
      { schema: { params: connectionParamsSchema } },
      async (request, reply) => {
        await service.confirmRedemption(request.params.id);
        return reply.status(204).send();
      },
    );

    app.patch(
      '/investments/:id',
      {
        schema: {
          params: investmentParamsSchema,
          body: updateInvestmentBodySchema,
          response: { 200: manualInvestmentResponseSchema },
        },
      },
      async (request) =>
        toManualInvestmentResponse(await service.updateManual(request.params.id, request.body)),
    );

    app.delete(
      '/investments/:id',
      { schema: { params: investmentParamsSchema } },
      async (request, reply) => {
        await service.removeManual(request.params.id);
        return reply.status(204).send();
      },
    );
  };
}
