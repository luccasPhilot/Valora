import { z } from 'zod';

import type { DateWindow, MarketIndexCode, MarketIndexEntry } from './market-indices.types.js';

/** Tempo máximo de cada pedido: o Banco Central fora do ar não segura a sincronização. */
export const BCB_TIMEOUT_MS = 10_000;
const BCB_SERIES_URL = 'https://api.bcb.gov.br/dados/serie';
// Códigos no Sistema Gerenciador de Séries Temporais (SGS) do Banco Central.
const SGS_SERIES: Readonly<Record<MarketIndexCode, number>> = { CDI: 12, SELIC: 11, IPCA: 433 };
const BCB_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

const seriesResponseSchema = z.array(
  z
    .object({
      data: z
        .string()
        .transform((date) => date.replace(BCB_DATE_PATTERN, '$3-$2-$1'))
        .pipe(z.iso.date()),
      valor: z.string().regex(DECIMAL_PATTERN).transform(Number),
    })
    .transform(({ data, valor }): MarketIndexEntry => ({ date: data, percent: valor })),
);

export class BcbResponseError extends Error {
  constructor(code: MarketIndexCode, statusCode: number) {
    super(`O Banco Central respondeu ${statusCode} ao pedido do índice ${code}`);
    this.name = 'BcbResponseError';
  }
}

export interface BcbClientOptions {
  readonly fetch: typeof globalThis.fetch;
  readonly timeoutMs?: number;
}

function toBcbDate(isoDate: string): string {
  return isoDate.split('-').reverse().join('/');
}

function seriesUrl(code: MarketIndexCode, { from, to }: DateWindow): string {
  const query = new URLSearchParams({
    formato: 'json',
    dataInicial: toBcbDate(from),
    dataFinal: toBcbDate(to),
  });
  return `${BCB_SERIES_URL}/bcdata.sgs.${SGS_SERIES[code]}/dados?${query.toString()}`;
}

/**
 * Único ponto do backend que fala com o Banco Central. A API é pública e sem chave: o pedido leva só
 * a série, o formato e as datas, nunca um dado do usuário.
 */
export class BcbClient {
  private readonly timeoutMs: number;

  constructor(private readonly options: BcbClientOptions) {
    this.timeoutMs = options.timeoutMs ?? BCB_TIMEOUT_MS;
  }

  async fetchSeries(code: MarketIndexCode, window: DateWindow): Promise<MarketIndexEntry[]> {
    const { fetch } = this.options;
    const response = await fetch(seriesUrl(code, window), {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new BcbResponseError(code, response.status);
    return seriesResponseSchema.parse(await response.json());
  }
}
