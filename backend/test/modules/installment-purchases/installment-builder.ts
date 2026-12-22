import type { CycleBill } from '../../../src/modules/installment-purchases/bill-cycle.js';
import type { InstallmentTransaction } from '../../../src/modules/installment-purchases/purchase-grouping.js';

export const CARD_ID = 'gold';

/** Parcela 1 de 3 de R$ 130,68, comprada em 17/12/2026: o caso real que motivou a tela. */
export function installment(
  overrides: Partial<InstallmentTransaction> = {},
): InstallmentTransaction {
  const installmentNumber = overrides.installmentNumber ?? 1;
  return {
    id: `tx-${String(installmentNumber)}`,
    accountId: CARD_ID,
    date: '2026-12-17',
    purchaseDate: '2026-12-17',
    descriptionNormalized: 'LOJA X',
    amountCents: -13068,
    isPending: false,
    installmentNumber,
    installmentTotal: 3,
    ...overrides,
  };
}

/** O cartão fecha no dia 11 e vence no dia 18. */
export const DECEMBER_BILL: CycleBill = {
  closingDate: '2026-12-11',
  dueDate: '2026-12-18',
  status: 'paid',
};
