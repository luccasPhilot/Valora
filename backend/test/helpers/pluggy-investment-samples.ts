// Investimentos inventados, no formato do Pluggy, com o que o Valora guarda de cada um. A sincronização
// e a migration que preencheu as posições antigas usam os mesmos exemplos: as duas têm que concordar.

export interface PluggyInvestmentSample {
  readonly raw: Readonly<Record<string, unknown>>;
  readonly expected: Readonly<Record<string, unknown>>;
}

const NOTHING_INFORMED = {
  appliedCents: null,
  grossCents: null,
  incomeTaxCents: null,
  iofCents: null,
  indexer: null,
  indexerPercent: null,
  fixedAnnualPercent: null,
  lastTwelveMonthsPercent: null,
  purchaseDate: null,
  dueDate: null,
  issuerName: null,
  paysCoupon: null,
};

export const PLUGGY_INVESTMENT_SAMPLES: Readonly<Record<string, PluggyInvestmentSample>> = {
  cdb: {
    raw: {
      amountOriginal: 9000,
      amount: 10100,
      taxes: 200,
      taxes2: 0,
      balance: 9900,
      rate: 108,
      rateType: 'CDI',
      fixedAnnualRate: 0,
      lastTwelveMonthsRate: null,
      purchaseDate: '2026-02-20T03:00:00.000Z',
      dueDate: '2029-03-15T03:00:00.000Z',
      issuer: ' Banco Exemplo S.A. ',
      couponPayment: null,
      value: 1.12,
    },
    expected: {
      ...NOTHING_INFORMED,
      appliedCents: 900000,
      grossCents: 1010000,
      incomeTaxCents: 20000,
      iofCents: 0,
      indexer: 'CDI',
      indexerPercent: 108,
      purchaseDate: '2026-02-20',
      dueDate: '2029-03-15',
      issuerName: 'Banco Exemplo S.A.',
    },
  },
  inflation_treasury: {
    raw: {
      rate: 100,
      rateType: 'IPCA',
      fixedAnnualRate: 7.45,
      couponPayment: { hasCoupon: false, periodicity: null, additionalInfo: null },
    },
    expected: {
      ...NOTHING_INFORMED,
      indexer: 'IPCA',
      indexerPercent: 100,
      fixedAnnualPercent: 7.45,
      paysCoupon: false,
    },
  },
  selic_treasury_with_four_decimals: {
    raw: { rate: 100.0497, rateType: 'SELIC', fixedAnnualRate: null },
    expected: { ...NOTHING_INFORMED, indexer: 'SELIC', indexerPercent: 100.0497 },
  },
  cri_with_periodic_interest: {
    raw: {
      rate: 110,
      rateType: 'CDI',
      couponPayment: { hasCoupon: true, periodicity: 'SEMESTERLY', additionalInfo: null },
    },
    expected: { ...NOTHING_INFORMED, indexer: 'CDI', indexerPercent: 110, paysCoupon: true },
  },
  fund: {
    raw: {
      amountOriginal: null,
      amount: 5000,
      taxes: 0,
      taxes2: 0,
      rate: null,
      rateType: null,
      fixedAnnualRate: null,
      lastTwelveMonthsRate: 12.34,
      purchaseDate: null,
      dueDate: null,
      issuer: null,
      value: 3.14159265,
    },
    expected: {
      ...NOTHING_INFORMED,
      grossCents: 500000,
      incomeTaxCents: 0,
      iofCents: 0,
      lastTwelveMonthsPercent: 12.34,
    },
  },
  fixed_rate: {
    raw: { rate: null, rateType: null, fixedAnnualRate: 12.5 },
    expected: { ...NOTHING_INFORMED, fixedAnnualPercent: 12.5 },
  },
  fixed_rate_with_zero_percent_of_an_indexer: {
    raw: { rate: 0, rateType: 'CDI', fixedAnnualRate: 12.5 },
    expected: { ...NOTHING_INFORMED, fixedAnnualPercent: 12.5 },
  },
  zero_applied_amount: {
    raw: { amountOriginal: 0, amount: 1000 },
    expected: { ...NOTHING_INFORMED, grossCents: 100000 },
  },
  dates_with_and_without_time: {
    raw: { purchaseDate: '2026-12-18T01:30:00.000Z', dueDate: '2028-06-23T00:00:00.000Z' },
    expected: { ...NOTHING_INFORMED, purchaseDate: '2026-12-17', dueDate: '2028-06-23' },
  },
  date_written_without_time: {
    raw: { dueDate: '2028-06-23' },
    expected: { ...NOTHING_INFORMED, dueDate: '2028-06-23' },
  },
  // 1,005 × 100 dá 100,49999… em ponto flutuante: os dois lados têm que arredondar para 100 centavos.
  half_cent: {
    raw: { amountOriginal: 1.005, amount: 1234.56789012345 },
    expected: { ...NOTHING_INFORMED, appliedCents: 100, grossCents: 123457 },
  },
  values_that_do_not_fit: {
    raw: { amountOriginal: 1e300, amount: 1e16, taxes: -1e16, value: 1e15 },
    expected: NOTHING_INFORMED,
  },
  unexpected_formats: {
    raw: {
      amountOriginal: '9000',
      amount: { gross: 10100 },
      taxes: 'isento',
      taxes2: [],
      rate: '108%',
      rateType: 7,
      fixedAnnualRate: '5',
      lastTwelveMonthsRate: 'n/d',
      purchaseDate: '2026-13-45T00:00:00.000Z',
      dueDate: 'a definir',
      issuer: 5,
      couponPayment: 'semestral',
      value: 'R$ 1,12',
    },
    expected: NOTHING_INFORMED,
  },
  unreadable_percent_of_a_known_indexer: {
    raw: { rate: '108%', rateType: 'CDI' },
    expected: { ...NOTHING_INFORMED, indexer: 'CDI' },
  },
  blank_texts: {
    raw: { rateType: '', issuer: '   ', couponPayment: {} },
    expected: NOTHING_INFORMED,
  },
  nothing_informed: { raw: {}, expected: NOTHING_INFORMED },
};
