import { percentWithOneDecimal, roundPercent } from '../../shared/percent.js';
import {
  type MarketRates,
  toAnnualPercent,
  toDailyPercent,
} from '../market-indices/market-rates.js';
import type { ContractedRate } from './contracted-rate.js';
import {
  type InvestmentGroup,
  type InvestmentItem,
  type InvestmentOverview,
  type InvestmentPosition,
  sumBalances,
} from './investment-groups.js';

export interface ReturnsContext {
  readonly rates: MarketRates;
  /** `AAAA-MM-DD` em São Paulo: decide se um título já venceu. */
  readonly today: string;
}

export interface Gain {
  readonly cents: number;
  /** Sobre o valor aplicado, com uma casa. */
  readonly percent: number;
}

export interface PortfolioGain extends Gain {
  /** Fatia do saldo total que entrou na conta. */
  readonly coveragePercent: number;
}

export interface PortfolioAnnualRate {
  readonly percent: number;
  /** O equivalente em "% do CDI"; nulo enquanto não há CDI guardado. */
  readonly cdiPercent: number | null;
  readonly coveragePercent: number;
}

/** Rentabilidade passada de um fundo. Não é taxa e nunca entra na média da carteira. */
export interface LastTwelveMonths {
  readonly percent: number;
  readonly cdiPercent: number | null;
}

export interface InvestmentItemWithReturns extends InvestmentItem {
  /** Antes do imposto de renda; nula quando não dá para calcular. */
  readonly annualRatePercent: number | null;
  readonly lastTwelveMonths: LastTwelveMonths | null;
  readonly gain: Gain | null;
}

export interface InvestmentOverviewWithReturns {
  readonly totals: InvestmentOverview['totals'] & {
    readonly annualRate: PortfolioAnnualRate | null;
    readonly gain: PortfolioGain | null;
  };
  readonly marketRates: {
    readonly cdi: { readonly annualPercent: number; readonly date: string } | null;
    readonly ipca: { readonly twelveMonthsPercent: number; readonly month: string } | null;
  };
  readonly groups: (Omit<InvestmentGroup, 'items'> & {
    readonly items: InvestmentItemWithReturns[];
  })[];
}

function compound(firstPercent: number, secondPercent: number): number {
  return ((1 + firstPercent / 100) * (1 + secondPercent / 100) - 1) * 100;
}

// O percentual do CDI e da Selic entra na taxa do dia, como os bancos fazem. O IPCA futuro ninguém
// sabe: vale o dos 12 últimos meses publicados.
function indexerAnnualPercent(
  indexer: string,
  indexerPercent: number,
  { cdi, selic, ipca }: MarketRates,
): number | null {
  const share = indexerPercent / 100;
  switch (indexer) {
    case 'CDI':
      return cdi && toAnnualPercent(cdi.dailyPercent * share);
    case 'SELIC':
      return selic && toAnnualPercent(selic.dailyPercent * share);
    case 'IPCA':
      return ipca && ipca.twelveMonthsPercent * share;
    default:
      return null;
  }
}

function contractAnnualPercent(rate: ContractedRate, rates: MarketRates): number | null {
  if (rate.indexer === null) return rate.fixedAnnualPercent;
  const indexed = indexerAnnualPercent(rate.indexer, rate.indexerPercent, rates);
  return indexed === null ? null : compound(indexed, rate.fixedAnnualPercent ?? 0);
}

/**
 * Quanto a posição rende ao ano, sem arredondar: o contrato com os índices de hoje, nunca o ganho
 * anualizado. Título vencido não tem taxa, porque o prazo combinado acabou.
 */
function annualPercentOf(
  { contractedRate, dueDate }: InvestmentPosition,
  { rates, today }: ReturnsContext,
): number | null {
  const isMatured = dueDate !== null && dueDate < today;
  if (contractedRate === null || isMatured) return null;
  return contractAnnualPercent(contractedRate, rates);
}

function toCdiPercent(percent: number, cdiPercent: number | null | undefined): number | null {
  return cdiPercent ? roundPercent((percent / cdiPercent) * 100, 1) : null;
}

function lastTwelveMonthsOf(
  { lastTwelveMonthsPercent }: InvestmentPosition,
  { rates }: ReturnsContext,
): LastTwelveMonths | null {
  if (lastTwelveMonthsPercent === null) return null;
  return {
    percent: roundPercent(lastTwelveMonthsPercent, 1),
    cdiPercent: toCdiPercent(lastTwelveMonthsPercent, rates.cdi?.twelveMonthsPercent),
  };
}

function gainOf({
  balanceCents,
  appliedCents,
}: Pick<InvestmentPosition, 'balanceCents' | 'appliedCents'>): Gain | null {
  // Aplicado zero não é "rendeu 100%": é um banco que não informou.
  if (!appliedCents) return null;
  const cents = balanceCents - appliedCents;
  return { cents, percent: percentWithOneDecimal(cents, appliedCents) };
}

function portfolioAnnualRate(
  items: readonly InvestmentItem[],
  context: ReturnsContext,
): PortfolioAnnualRate | null {
  const rated = items.flatMap((item) => {
    const annualPercent = annualPercentOf(item, context);
    return annualPercent === null ? [] : [{ balanceCents: item.balanceCents, annualPercent }];
  });
  const ratedCents = sumBalances(rated);
  if (ratedCents <= 0) return null;
  const weightedSum = rated.reduce(
    (sum, { balanceCents, annualPercent }) => sum + balanceCents * annualPercent,
    0,
  );
  const percent = weightedSum / ratedCents;
  return {
    percent: roundPercent(percent, 2),
    cdiPercent: toCdiPercent(toDailyPercent(percent), context.rates.cdi?.dailyPercent),
    coveragePercent: percentWithOneDecimal(ratedCents, sumBalances(items)),
  };
}

function portfolioGain(items: readonly InvestmentItem[]): PortfolioGain | null {
  const withApplied = items.filter(({ appliedCents }) => appliedCents !== null);
  const balanceCents = sumBalances(withApplied);
  const appliedCents = withApplied.reduce((sum, item) => sum + (item.appliedCents ?? 0), 0);
  const gain = gainOf({ balanceCents, appliedCents });
  const coveragePercent = percentWithOneDecimal(balanceCents, sumBalances(items));
  return gain && { ...gain, coveragePercent };
}

function toMarketRatesSummary({
  cdi,
  ipca,
}: MarketRates): InvestmentOverviewWithReturns['marketRates'] {
  return {
    cdi: cdi && { annualPercent: roundPercent(cdi.annualPercent, 2), date: cdi.date },
    ipca: ipca && {
      twelveMonthsPercent: roundPercent(ipca.twelveMonthsPercent, 2),
      month: ipca.month,
    },
  };
}

function withPositionReturns(
  item: InvestmentItem,
  context: ReturnsContext,
): InvestmentItemWithReturns {
  const annualPercent = annualPercentOf(item, context);
  return {
    ...item,
    annualRatePercent: annualPercent === null ? null : roundPercent(annualPercent, 2),
    lastTwelveMonths: lastTwelveMonthsOf(item, context),
    gain: gainOf(item),
  };
}

/** Acrescenta às posições quanto cada uma, e a carteira, rendem ao ano e já renderam. */
export function withReturns(
  overview: InvestmentOverview,
  context: ReturnsContext,
): InvestmentOverviewWithReturns {
  const items = overview.groups.flatMap((group) => group.items);
  return {
    totals: {
      ...overview.totals,
      annualRate: portfolioAnnualRate(items, context),
      gain: portfolioGain(items),
    },
    marketRates: toMarketRatesSummary(context.rates),
    groups: overview.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => withPositionReturns(item, context)),
    })),
  };
}
