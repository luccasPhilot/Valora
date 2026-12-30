export const MARKET_INDEX_CODES = ['CDI', 'SELIC', 'IPCA'] as const;
export type MarketIndexCode = (typeof MARKET_INDEX_CODES)[number];

/** Um ponto da série, como o Banco Central publica: % ao dia no CDI e na Selic, % ao mês no IPCA. */
export interface MarketIndexEntry {
  /** O dia útil ou, no IPCA, o dia 1 do mês. */
  readonly date: string;
  readonly percent: number;
}

/** As séries guardadas, cada uma na ordem das datas. */
export type MarketIndexSeries = Readonly<Record<MarketIndexCode, readonly MarketIndexEntry[]>>;

export interface DateWindow {
  readonly from: string;
  readonly to: string;
}
