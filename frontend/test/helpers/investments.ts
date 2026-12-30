import type { InvestmentItem } from '@/lib/api/investments';

/** A rentabilidade de uma posição de `/investments` sem nenhum dado, como a API manda. */
export const NO_POSITION_RETURNS = {
  contractedRate: null,
  annualRatePercent: null,
  lastTwelveMonths: null,
  appliedCents: null,
  gain: null,
  grossCents: null,
  incomeTaxCents: null,
  iofCents: null,
  purchaseDate: null,
  dueDate: null,
  issuerName: null,
  paysCoupon: null,
};

/** A parte de `totals` que nenhuma posição sem taxa nem valor aplicado consegue preencher. */
export const NO_PORTFOLIO_RETURNS = { annualRate: null, gain: null };

/** Antes da primeira sincronização com o Banco Central. */
export const NO_MARKET_RATES = { cdi: null, ipca: null };

/** Um CDB do Open Finance sem taxa nem valor aplicado; cada teste preenche o que precisa. */
export function position(overrides: Partial<InvestmentItem> = {}): InvestmentItem {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'CDB Banco Azul',
    subtype: 'CDB',
    balanceCents: 100000,
    percent: 100,
    institutionName: 'Banco Azul',
    source: 'open_finance',
    balanceUpdatedOn: null,
    ...NO_POSITION_RETURNS,
    ...overrides,
  };
}

export function group(type: string, items: InvestmentItem[]) {
  return {
    type,
    totalCents: items.reduce((total, { balanceCents }) => total + balanceCents, 0),
    percent: 100,
    items,
  };
}

interface OverviewOverrides {
  readonly totals?: Record<string, unknown>;
  readonly marketRates?: Record<string, unknown>;
}

/** A resposta de `/investments` com estes grupos; sem rendimento e sem índices, por padrão. */
export function overviewOf(
  groups: ReturnType<typeof group>[],
  { totals, marketRates }: OverviewOverrides = {},
) {
  return {
    totals: {
      totalCents: groups.reduce((total, { totalCents }) => total + totalCents, 0),
      positionsCount: groups.flatMap(({ items }) => items).length,
      closedCount: 0,
      ...NO_PORTFOLIO_RETURNS,
      ...totals,
    },
    marketRates: marketRates ?? NO_MARKET_RATES,
    groups,
    heldConnections: [],
  };
}
