import { z } from 'zod';

import { apiGet } from '../api-client';

// Contrato de /installment-purchases. O backend é o dono; estes schemas são a cópia do front
// (backend/src/modules/installment-purchases/installment-purchases.routes.ts). Os meses vêm como o
// dia 1 do mês da fatura, e os valores já positivos.

const PURCHASE_PAGE_SIZE = 30;

const cardSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  lastDigits: z.string().nullable(),
  /** A marca do banco do cartão, ou nulo fora do catálogo. */
  brandId: z.string().nullable(),
});

const purchaseSchema = z.object({
  id: z.uuid(),
  description: z.string(),
  card: cardSchema,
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
  purchaseDate: z.iso.date(),
  installmentCents: z.int(),
  totalCents: z.int(),
  paidCents: z.int(),
  remainingCents: z.int(),
  paidCount: z.int(),
  /** A maior parcela que já chegou do banco. */
  currentNumber: z.int(),
  installmentTotal: z.int(),
  lastMonth: z.iso.date(),
});

const installmentSchema = z.object({
  number: z.int(),
  amountCents: z.int(),
  status: z.enum(['received', 'projected', 'before_history']),
  isPaid: z.boolean(),
  /** Nulo na parcela anterior ao histórico do Valora. */
  billMonth: z.iso.date().nullable(),
  isEstimated: z.boolean(),
  date: z.iso.date().nullable(),
  /** Só na parcela que já chegou do banco. */
  transactionId: z.uuid().nullable(),
});

const purchaseDetailSchema = purchaseSchema.extend({ installments: z.array(installmentSchema) });

const purchasePageSchema = z.object({
  items: z.array(purchaseSchema),
  pagination: z.object({ page: z.int(), limit: z.int(), total: z.int() }),
});

const summarySchema = z.object({
  months: z.array(z.object({ month: z.iso.date(), totalCents: z.int() })),
  remainingCents: z.int(),
  activeCount: z.int(),
  lastMonth: z.iso.date().nullable(),
  cards: z.array(
    cardSchema.extend({
      remainingCents: z.int(),
      creditLimitCents: z.int().nullable(),
      /** De 0 a 100, com uma casa; nulo quando o banco não informa o limite. */
      limitPercent: z.number().nullable(),
    }),
  ),
});

export type InstallmentPurchase = z.infer<typeof purchaseSchema>;
export type InstallmentPurchaseStatus = InstallmentPurchase['status'];
export type InstallmentPurchaseDetail = z.infer<typeof purchaseDetailSchema>;
export type Installment = z.infer<typeof installmentSchema>;
export type InstallmentPurchasePage = z.infer<typeof purchasePageSchema>;
export type InstallmentSummary = z.infer<typeof summarySchema>;

export interface InstallmentPurchaseQuery {
  readonly status: InstallmentPurchaseStatus;
  /** Um cartão; nulo para todos. */
  readonly accountId: string | null;
}

export function listInstallmentPurchases(
  { status, accountId }: InstallmentPurchaseQuery,
  page: number,
): Promise<InstallmentPurchasePage> {
  const params = new URLSearchParams({
    status,
    page: String(page),
    limit: String(PURCHASE_PAGE_SIZE),
  });
  if (accountId) params.set('accountId', accountId);
  return apiGet(`/installment-purchases?${params.toString()}`, purchasePageSchema);
}

export function getInstallmentSummary(accountId: string | null): Promise<InstallmentSummary> {
  const query = accountId ? `?${new URLSearchParams({ accountId }).toString()}` : '';
  return apiGet(`/installment-purchases/summary${query}`, summarySchema);
}

/** Aceita o id de qualquer parcela recebida da compra. */
export function getInstallmentPurchase(id: string): Promise<InstallmentPurchaseDetail> {
  return apiGet(`/installment-purchases/${id}`, purchaseDetailSchema);
}
