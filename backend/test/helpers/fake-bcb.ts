import type { MarketIndexCode } from '../../src/modules/market-indices/market-indices.types.js';

/** Um ponto da série como o Banco Central manda: data em dd/MM/aaaa e valor em texto. */
export interface BcbPoint {
  readonly data: string;
  readonly valor: string;
}

const CODE_BY_SERIES: Readonly<Record<string, MarketIndexCode>> = {
  '12': 'CDI',
  '11': 'SELIC',
  '433': 'IPCA',
};
const SERIES_PATTERN = /bcdata\.sgs\.(\d+)\/dados/;

/** Banco Central de mentira: responde cada série com o que o teste guardou. */
export class FakeBcb {
  readonly requestedUrls: string[] = [];
  readonly offlineIndices = new Set<MarketIndexCode>();
  readonly series: Record<MarketIndexCode, readonly BcbPoint[]> = {
    CDI: [{ data: '13/11/2026', valor: '0.050788' }],
    SELIC: [{ data: '13/11/2026', valor: '0.050788' }],
    IPCA: [{ data: '01/10/2026', valor: '0.44' }],
  };

  readonly fetch: typeof globalThis.fetch = async (input) => {
    const url = String(input);
    this.requestedUrls.push(url);
    const code = CODE_BY_SERIES[SERIES_PATTERN.exec(url)?.[1] ?? ''];
    if (!code) throw new Error(`Banco Central falso: pedido inesperado para ${url}`);
    if (this.offlineIndices.has(code)) throw new TypeError('fetch failed');
    return Response.json(this.series[code]);
  };
}
