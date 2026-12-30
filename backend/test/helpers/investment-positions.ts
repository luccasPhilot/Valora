import type { InvestmentPosition } from '../../src/modules/investments/investment-groups.js';

/** Posição aberta só com o básico: sem taxa, sem valor aplicado e sem datas. */
export function buildPosition(overrides: Partial<InvestmentPosition> = {}): InvestmentPosition {
  return {
    id: crypto.randomUUID(),
    name: 'CDB Banco',
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    balanceCents: 100000,
    institutionName: 'Banco de teste',
    source: 'open_finance',
    balanceUpdatedOn: null,
    contractedRate: null,
    lastTwelveMonthsPercent: null,
    appliedCents: null,
    grossCents: null,
    incomeTaxCents: null,
    iofCents: null,
    purchaseDate: null,
    dueDate: null,
    issuerName: null,
    paysCoupon: null,
    ...overrides,
  };
}
