import { addMonthsKeepingDay, todayInSaoPaulo } from '../../shared/dates.js';
import type { BcbClient } from './bcb-client.js';
import type { MarketIndicesRepository } from './market-indices.repository.js';
import {
  type DateWindow,
  MARKET_INDEX_CODES,
  type MarketIndexCode,
} from './market-indices.types.js';
import { calculateMarketRates, type MarketRates } from './market-rates.js';

/** Cobre os 12 meses das taxas com folga para o IPCA, que só sai no mês seguinte. */
const REFRESH_WINDOW_MONTHS = 18;

export interface MarketIndicesLogger {
  warn(details: Record<string, unknown>, message: string): void;
}

export interface MarketIndicesServiceDependencies {
  readonly client: Pick<BcbClient, 'fetchSeries'>;
  readonly repository: Pick<MarketIndicesRepository, 'save' | 'findRecentSeries'>;
  readonly logger: MarketIndicesLogger;
  readonly now: () => Date;
}

export class MarketIndicesService {
  constructor(private readonly deps: MarketIndicesServiceDependencies) {}

  /**
   * Busca de novo os últimos 18 meses de cada índice, então dias perdidos se preenchem sozinhos.
   * Nunca rejeita: a série que falha deixa só o log e o que já estava guardado continua valendo.
   */
  async refresh(): Promise<void> {
    const to = todayInSaoPaulo(this.deps.now());
    const window = { from: addMonthsKeepingDay(to, -REFRESH_WINDOW_MONTHS), to };
    await Promise.all(MARKET_INDEX_CODES.map((code) => this.refreshIndex(code, window)));
  }

  async currentRates(): Promise<MarketRates> {
    return calculateMarketRates(await this.deps.repository.findRecentSeries());
  }

  private async refreshIndex(code: MarketIndexCode, window: DateWindow): Promise<void> {
    try {
      const entries = await this.deps.client.fetchSeries(code, window);
      await this.deps.repository.save(code, entries);
    } catch (error) {
      const errorType = error instanceof Error ? error.name : 'unknown';
      this.deps.logger.warn({ index: code, errorType }, 'market index refresh failed');
    }
  }
}
