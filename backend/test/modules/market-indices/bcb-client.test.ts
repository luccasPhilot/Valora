import { describe, expect, it, vi } from 'vitest';

import { BcbClient } from '../../../src/modules/market-indices/bcb-client.js';

const WINDOW = { from: '2025-06-28', to: '2026-12-28' };
const SHORT_TIMEOUT_MS = 20;

function fetchAnswering(body: string, status = 200) {
  return vi.fn<typeof globalThis.fetch>(async () => new Response(body, { status }));
}

function hangingFetch(): typeof globalThis.fetch {
  return (_input, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });
}

describe('BcbClient', () => {
  it('should_return_iso_dates_and_numbers_when_the_answer_is_valid', async () => {
    // Arrange
    const fetch = fetchAnswering(
      '[{"data":"23/12/2026","valor":"0.050788"},{"data":"24/12/2026","valor":"-0.11"}]',
    );
    // Act
    const entries = await new BcbClient({ fetch }).fetchSeries('CDI', WINDOW);
    // Assert
    expect(entries).toEqual([
      { date: '2026-12-23', percent: 0.050788 },
      { date: '2026-12-24', percent: -0.11 },
    ]);
  });

  it.each([
    ['CDI', 12],
    ['SELIC', 11],
    ['IPCA', 433],
  ] as const)(
    'should_send_only_the_series_the_format_and_the_dates_when_asking_for_%s',
    async (code, series) => {
      // Arrange
      const fetch = fetchAnswering('[]');
      // Act
      await new BcbClient({ fetch }).fetchSeries(code, WINDOW);
      // Assert
      const [target, init] = fetch.mock.calls[0] ?? [];
      const url = new URL(String(target));
      expect(url.origin + url.pathname).toBe(
        `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${series}/dados`,
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        formato: 'json',
        dataInicial: '28/06/2025',
        dataFinal: '28/12/2026',
      });
      expect(Object.keys(init ?? {})).toEqual(['signal']);
    },
  );

  it.each([
    ['html', '<html><body>Requisição inválida</body></html>'],
    ['a_value_that_is_not_a_number', '[{"data":"24/12/2026","valor":"n/d"}]'],
    ['an_empty_value', '[{"data":"24/12/2026","valor":""}]'],
    ['a_date_that_does_not_exist', '[{"data":"31/02/2026","valor":"0.05"}]'],
    ['an_object_instead_of_a_list', '{"erro":"indisponível"}'],
  ])('should_reject_the_whole_series_when_the_answer_has_%s', async (_reason, body) => {
    // Arrange
    const client = new BcbClient({ fetch: fetchAnswering(body) });
    // Act
    const answer = client.fetchSeries('CDI', WINDOW);
    // Assert
    await expect(answer).rejects.toThrow();
  });

  it('should_reject_with_the_index_and_the_status_when_the_answer_is_not_ok', async () => {
    // Arrange
    const client = new BcbClient({ fetch: fetchAnswering('indisponível', 503) });
    // Act
    const answer = client.fetchSeries('IPCA', WINDOW);
    // Assert
    await expect(answer).rejects.toMatchObject({
      name: 'BcbResponseError',
      message: 'O Banco Central respondeu 503 ao pedido do índice IPCA',
    });
  });

  it('should_give_up_when_the_central_bank_does_not_answer_in_time', async () => {
    // Arrange
    const client = new BcbClient({ fetch: hangingFetch(), timeoutMs: SHORT_TIMEOUT_MS });
    // Act
    const answer = client.fetchSeries('SELIC', WINDOW);
    // Assert
    await expect(answer).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});
