import { addMonthsKeepingDay } from '../../shared/dates.js';
import type { MarketIndexEntry, MarketIndexSeries } from './market-indices.types.js';

/** Dias úteis de um ano, a convenção do mercado para levar uma taxa diária ao ano e de volta. */
const BUSINESS_DAYS_PER_YEAR = 252;
const MONTHS_PER_YEAR = 12;

export interface DailyRate {
  /** Variação do último dia guardado, como o Banco Central publica. */
  readonly dailyPercent: number;
  readonly annualPercent: number;
  /** O último dia guardado. */
  readonly date: string;
}

export interface CdiRate extends DailyRate {
  /** Acumulado dos 12 meses até `date`; nulo enquanto a série guardada não cobre o período todo. */
  readonly twelveMonthsPercent: number | null;
}

export interface IpcaRate {
  /** Acumulado dos 12 últimos meses publicados. */
  readonly twelveMonthsPercent: number;
  /** O último mês publicado, como AAAA-MM. */
  readonly month: string;
}

/** Taxas de referência, sem arredondar. Nulo = ainda não há dados guardados para calcular. */
export interface MarketRates {
  readonly cdi: CdiRate | null;
  readonly selic: DailyRate | null;
  readonly ipca: IpcaRate | null;
}

export function toAnnualPercent(dailyPercent: number): number {
  return ((1 + dailyPercent / 100) ** BUSINESS_DAYS_PER_YEAR - 1) * 100;
}

export function toDailyPercent(annualPercent: number): number {
  return ((1 + annualPercent / 100) ** (1 / BUSINESS_DAYS_PER_YEAR) - 1) * 100;
}

function accumulate(entries: readonly MarketIndexEntry[]): number {
  const factor = entries.reduce((product, { percent }) => product * (1 + percent / 100), 1);
  return (factor - 1) * 100;
}

function dailyRateOf(entries: readonly MarketIndexEntry[]): DailyRate | null {
  const latest = entries.at(-1);
  if (!latest) return null;
  return {
    dailyPercent: latest.percent,
    annualPercent: toAnnualPercent(latest.percent),
    date: latest.date,
  };
}

function twelveMonthsUntil(entries: readonly MarketIndexEntry[], lastDate: string): number | null {
  const periodStart = addMonthsKeepingDay(lastDate, -MONTHS_PER_YEAR);
  const isPeriodCovered = entries.some(({ date }) => date <= periodStart);
  if (!isPeriodCovered) return null;
  return accumulate(entries.filter(({ date }) => date > periodStart));
}

function cdiRateOf(entries: readonly MarketIndexEntry[]): CdiRate | null {
  const rate = dailyRateOf(entries);
  return rate && { ...rate, twelveMonthsPercent: twelveMonthsUntil(entries, rate.date) };
}

function ipcaRateOf(entries: readonly MarketIndexEntry[]): IpcaRate | null {
  const lastMonths = entries.slice(-MONTHS_PER_YEAR);
  const [first, latest] = [lastMonths.at(0), lastMonths.at(-1)];
  if (!first || !latest) return null;
  // Com menos de 12 meses, ou com um faltando no meio, a conta não seria a de um ano.
  if (first.date !== addMonthsKeepingDay(latest.date, 1 - MONTHS_PER_YEAR)) return null;
  return { twelveMonthsPercent: accumulate(lastMonths), month: latest.date.slice(0, 7) };
}

export function calculateMarketRates(series: MarketIndexSeries): MarketRates {
  return {
    cdi: cdiRateOf(series.CDI),
    selic: dailyRateOf(series.SELIC),
    ipca: ipcaRateOf(series.IPCA),
  };
}
