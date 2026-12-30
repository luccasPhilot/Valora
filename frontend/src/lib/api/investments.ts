import { z } from 'zod';

import { apiDelete, apiGet, apiPatch, apiPost, apiPostNoContent } from '../api-client';

// Contrato de /investments. O backend é o dono; estes schemas são a cópia do front
// (backend/src/modules/investments/investments.routes.ts). Os tipos chegam como códigos do Pluggy.

// A taxa como no contrato: um percentual do indexador, com ou sem taxa fixa, ou só a taxa fixa.
const contractedRateSchema = z.union([
  z.object({
    /** Código do indexador no Pluggy (`CDI`, `IPCA`...). */
    indexer: z.string(),
    /** `110` é "110% do CDI". */
    indexerPercent: z.number(),
    fixedAnnualPercent: z.number().nullable(),
  }),
  z.object({
    indexer: z.null(),
    indexerPercent: z.null(),
    fixedAnnualPercent: z.number(),
  }),
]);

const gainSchema = z.object({
  cents: z.int(),
  /** Sobre o valor aplicado, com uma casa decimal. */
  percent: z.number(),
});

// Os campos de rentabilidade vêm nulos quando o banco não manda, ou o usuário não digitou, o dado.
const investmentItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  subtype: z.string().nullable(),
  balanceCents: z.int(),
  /** Fatia do total, de 0 a 100, com uma casa decimal. */
  percent: z.number(),
  institutionName: z.string(),
  /** `manual`: cadastrada à mão; só ela pode ser editada e excluída. */
  source: z.enum(['open_finance', 'manual']),
  /** AAAA-MM-DD do último valor informado; só em posição manual. */
  balanceUpdatedOn: z.string().nullable(),
  contractedRate: contractedRateSchema.nullable(),
  /** Quanto rende por ano pelo contrato e pelos índices de hoje, antes do imposto de renda. */
  annualRatePercent: z.number().nullable(),
  /** O que um fundo já rendeu em 12 meses; `cdiPercent` compara com o CDI do mesmo período. */
  lastTwelveMonths: z.object({ percent: z.number(), cdiPercent: z.number().nullable() }).nullable(),
  appliedCents: z.int().nullable(),
  /** O saldo menos o valor aplicado. */
  gain: gainSchema.nullable(),
  /** O valor antes dos impostos; `balanceCents` já é o líquido. */
  grossCents: z.int().nullable(),
  incomeTaxCents: z.int().nullable(),
  iofCents: z.int().nullable(),
  purchaseDate: z.iso.date().nullable(),
  dueDate: z.iso.date().nullable(),
  issuerName: z.string().nullable(),
  /** Paga juros no caminho: o que já caiu na conta não está em `gain`. */
  paysCoupon: z.boolean().nullable(),
});

const manualInvestmentSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  institutionName: z.string(),
  type: z.string(),
  balanceCents: z.int(),
  source: z.literal('manual'),
  balanceUpdatedOn: z.string().nullable(),
  appliedCents: z.int().nullable(),
  contractedRate: contractedRateSchema.nullable(),
  dueDate: z.iso.date().nullable(),
});

const investmentGroupSchema = z.object({
  /** Código do tipo no Pluggy (`FIXED_INCOME`, `MUTUAL_FUND`...). */
  type: z.string(),
  totalCents: z.int(),
  percent: z.number(),
  items: z.array(investmentItemSchema),
});

const heldConnectionSchema = z.object({
  connectionId: z.uuid(),
  institutionName: z.string(),
  /** AAAA-MM-DD dos valores mostrados: o último dia em que o banco mandou investimentos com saldo. */
  /** Quantos investimentos do banco não vieram e estão com o valor antigo. */
  positionsCount: z.int().positive(),
  valuesDate: z.iso.date(),
});

const investmentsSchema = z.object({
  totals: z.object({
    totalCents: z.int(),
    positionsCount: z.int(),
    /** Posições zeradas (resgatadas): não aparecem em `groups`. */
    closedCount: z.int(),
    /** Média das taxas ao ano, pesada pelo saldo; nula quando nenhuma posição tem taxa. */
    annualRate: z
      .object({
        percent: z.number(),
        /** O equivalente em "% do CDI"; nulo enquanto o app não tem o CDI. */
        cdiPercent: z.number().nullable(),
        /** A fatia da carteira que entrou na conta. */
        coveragePercent: z.number(),
      })
      .nullable(),
    /** Soma das posições com valor aplicado; nula quando nenhuma tem. */
    gain: gainSchema.extend({ coveragePercent: z.number() }).nullable(),
  }),
  marketRates: z.object({
    /** CDI do último dia publicado, ao ano. */
    cdi: z.object({ annualPercent: z.number(), date: z.iso.date() }).nullable(),
    /** IPCA dos 12 últimos meses publicados; `month` é o último, como AAAA-MM. */
    ipca: z.object({ twelveMonthsPercent: z.number(), month: z.string() }).nullable(),
  }),
  groups: z.array(investmentGroupSchema),
  /** Bancos que deixaram de mandar os investimentos; as posições deles continuam em `groups`. */
  heldConnections: z.array(heldConnectionSchema),
});

/** Tipos que uma posição manual aceita (`CRYPTO` é do Valora; o Pluggy não tem tipo de cripto). */
export const MANUAL_INVESTMENT_TYPES = [
  'FIXED_INCOME',
  'MUTUAL_FUND',
  'EQUITY',
  'ETF',
  'CRYPTO',
  'OTHER',
] as const;

export type ManualInvestmentType = (typeof MANUAL_INVESTMENT_TYPES)[number];

export interface ManualInvestmentInput {
  readonly name: string;
  readonly institutionName: string;
  readonly type: ManualInvestmentType;
  readonly balanceCents: number;
  // Opcionais: sem eles a posição não tem rendimento, taxa ou vencimento. Na edição, `null` remove.
  readonly appliedCents?: number | null;
  readonly contractedRate?: ContractedRate | null;
  readonly dueDate?: string | null;
}

export type ManualInvestmentChanges = Partial<ManualInvestmentInput>;

export type ContractedRate = z.infer<typeof contractedRateSchema>;
export type InvestmentGain = z.infer<typeof gainSchema>;
export type InvestmentItem = z.infer<typeof investmentItemSchema>;
export type MarketRates = z.infer<typeof investmentsSchema>['marketRates'];
export type InvestmentGroup = z.infer<typeof investmentGroupSchema>;
export type HeldConnection = z.infer<typeof heldConnectionSchema>;
export type Investments = z.infer<typeof investmentsSchema>;

// Sem paginação: são poucas dezenas de posições no máximo.
export function getInvestments(): Promise<Investments> {
  return apiGet('/investments', investmentsSchema);
}

/** Cadastra uma posição manual (o valor é em centavos, maior que zero). */
export function createManualInvestment(input: ManualInvestmentInput) {
  return apiPost('/investments', input, manualInvestmentSchema);
}

/** Edição parcial; só `balanceCents` muda a data da última atualização. Zero encerra a posição. */
export function updateManualInvestment(id: string, changes: ManualInvestmentChanges) {
  return apiPatch(`/investments/${id}`, changes, manualInvestmentSchema);
}

/** Apaga a posição, as fotos dela e os vínculos de metas. */
export function deleteManualInvestment(id: string): Promise<void> {
  return apiDelete(`/investments/${id}`);
}

/** Zera as posições mantidas do banco no Valora. Nada é feito no banco. */
export function confirmInvestmentsRedemption(connectionId: string): Promise<void> {
  return apiPostNoContent(`/connections/${connectionId}/investments-redemption`);
}
