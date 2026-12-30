import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  NO_MARKET_RATES,
  NO_PORTFOLIO_RETURNS,
  NO_POSITION_RETURNS,
} from '../../../test/helpers/investments';
import { createManualInvestment, getInvestments, updateManualInvestment } from './investments';

const ID = '00000000-0000-4000-8000-000000000001';
const CDI_PLUS_5 = { indexer: 'CDI', indexerPercent: 100, fixedAnnualPercent: 5 };

const CDB = {
  id: ID,
  name: 'CDB Exemplo',
  subtype: 'CDB',
  balanceCents: 990000,
  percent: 100,
  institutionName: 'Banco Exemplo',
  source: 'open_finance',
  balanceUpdatedOn: null,
  contractedRate: { indexer: 'CDI', indexerPercent: 108, fixedAnnualPercent: null },
  annualRatePercent: 14.82,
  lastTwelveMonths: { percent: 12, cdiPercent: 85.7 },
  appliedCents: 900000,
  gain: { cents: 90000, percent: 10 },
  grossCents: 1010000,
  incomeTaxCents: 20000,
  iofCents: 0,
  purchaseDate: '2026-02-20',
  dueDate: '2029-03-15',
  issuerName: 'Banco Exemplo S.A.',
  paysCoupon: false,
};
const FULL_RESPONSE = {
  totals: {
    totalCents: 990000,
    positionsCount: 1,
    closedCount: 0,
    annualRate: { percent: 14.82, cdiPercent: 108, coveragePercent: 100 },
    gain: { cents: 90000, percent: 10, coveragePercent: 100 },
  },
  marketRates: {
    cdi: { annualPercent: 13.65, date: '2026-12-24' },
    ipca: { twelveMonthsPercent: 4.83, month: '2026-11' },
  },
  groups: [{ type: 'FIXED_INCOME', totalCents: 990000, percent: 100, items: [CDB] }],
  heldConnections: [
    { connectionId: ID, institutionName: 'Inter', positionsCount: 8, valuesDate: '2026-12-25' },
  ],
};
const SAVED = {
  id: ID,
  name: 'Oferta',
  institutionName: 'INCO',
  type: 'MUTUAL_FUND',
  balanceCents: 2500000,
  source: 'manual',
  balanceUpdatedOn: '2026-11-15',
  appliedCents: 2400000,
  contractedRate: CDI_PLUS_5,
  dueDate: '2028-03-15',
};

function stubFetch(body: unknown) {
  const fetchMock = vi.fn((_input: string, _init?: RequestInit) =>
    Promise.resolve(Response.json(body)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof stubFetch>): unknown {
  return JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getInvestments', () => {
  it('should_keep_every_return_field_when_the_api_sends_them', async () => {
    // Arrange
    stubFetch(FULL_RESPONSE);
    // Act
    const investments = await getInvestments();
    // Assert
    expect(investments).toEqual(FULL_RESPONSE);
  });

  it('should_accept_nulls_when_nothing_is_known_about_the_returns', async () => {
    // Arrange
    const response = {
      ...FULL_RESPONSE,
      totals: { ...FULL_RESPONSE.totals, ...NO_PORTFOLIO_RETURNS },
      marketRates: NO_MARKET_RATES,
      groups: [{ ...FULL_RESPONSE.groups[0], items: [{ ...CDB, ...NO_POSITION_RETURNS }] }],
    };
    stubFetch(response);
    // Act
    const investments = await getInvestments();
    // Assert
    expect(investments).toEqual(response);
  });
});

describe('createManualInvestment', () => {
  it('should_send_and_receive_the_optional_fields_when_they_are_filled', async () => {
    // Arrange
    const input = {
      name: 'Oferta',
      institutionName: 'INCO',
      type: 'MUTUAL_FUND',
      balanceCents: 2500000,
      appliedCents: 2400000,
      contractedRate: CDI_PLUS_5,
      dueDate: '2028-03-15',
    } as const;
    const fetchMock = stubFetch(SAVED);
    // Act
    const saved = await createManualInvestment(input);
    // Assert
    expect({ sent: sentBody(fetchMock), saved }).toEqual({ sent: input, saved: SAVED });
  });
});

describe('updateManualInvestment', () => {
  it('should_send_null_when_an_optional_field_is_removed', async () => {
    // Arrange
    const changes = { appliedCents: null, contractedRate: null, dueDate: null };
    const fetchMock = stubFetch({ ...SAVED, ...changes });
    // Act
    await updateManualInvestment(ID, changes);
    // Assert
    expect(sentBody(fetchMock)).toEqual(changes);
  });
});
