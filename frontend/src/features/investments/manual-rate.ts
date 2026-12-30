import type { ContractedRate } from '@/lib/api/investments';
import { formatRate } from '@/lib/format';

/** Como a taxa foi combinada; o número é digitado à parte. */
export type RateKind = 'none' | 'cdi_percent' | 'cdi_plus' | 'ipca_plus' | 'fixed';

export interface RateFormValues {
  readonly rateKind: RateKind;
  /** O percentual como foi digitado ("12,5"); com `none`, não vale nada. */
  readonly ratePercent: string;
}

export const NO_RATE: RateFormValues = { rateKind: 'none', ratePercent: '' };

export const RATE_KIND_OPTIONS: readonly { readonly value: RateKind; readonly label: string }[] = [
  { value: 'none', label: 'Sem taxa' },
  { value: 'cdi_percent', label: '% do CDI' },
  { value: 'cdi_plus', label: 'CDI +' },
  { value: 'ipca_plus', label: 'IPCA +' },
  { value: 'fixed', label: 'Prefixada' },
];

const FULL_PERCENT = 100;
// Os limites da API: pegam quem digita 1500 no lugar de 15,00.
const MAX_CDI_PERCENT = 500;
const MAX_ANNUAL_PERCENT = 100;
const PERCENT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

export function isRateKind(value: string): value is RateKind {
  return RATE_KIND_OPTIONS.some((option) => option.value === value);
}

/** Lê "12,5" ou "12.5"; nulo se não for um número com até duas casas. */
function parsePercent(text: string): number | null {
  const trimmed = text.trim();
  return PERCENT_PATTERN.test(trimmed) ? Number(trimmed.replace(',', '.')) : null;
}

function toPercentText(percent: number): string {
  return formatRate(percent / FULL_PERCENT).replace('%', '');
}

/** A taxa salva, como o formulário a mostra. */
export function rateFormValuesOf(rate: ContractedRate | null): RateFormValues {
  if (rate === null) return NO_RATE;
  if (rate.indexer === null) {
    return { rateKind: 'fixed', ratePercent: toPercentText(rate.fixedAnnualPercent) };
  }
  if (rate.fixedAnnualPercent === null) {
    return { rateKind: 'cdi_percent', ratePercent: toPercentText(rate.indexerPercent) };
  }
  return {
    rateKind: rate.indexer === 'IPCA' ? 'ipca_plus' : 'cdi_plus',
    ratePercent: toPercentText(rate.fixedAnnualPercent),
  };
}

/** A taxa digitada, no formato da API; nula com "Sem taxa". */
export function toContractedRate({ rateKind, ratePercent }: RateFormValues): ContractedRate | null {
  const percent = parsePercent(ratePercent);
  if (rateKind === 'none' || percent === null) return null;
  switch (rateKind) {
    case 'cdi_percent':
      return { indexer: 'CDI', indexerPercent: percent, fixedAnnualPercent: null };
    case 'cdi_plus':
      return { indexer: 'CDI', indexerPercent: FULL_PERCENT, fixedAnnualPercent: percent };
    case 'ipca_plus':
      return { indexer: 'IPCA', indexerPercent: FULL_PERCENT, fixedAnnualPercent: percent };
    case 'fixed':
      return { indexer: null, indexerPercent: null, fixedAnnualPercent: percent };
  }
}

/** O que há de errado no percentual, em linguagem simples; indefinido quando ele vale. */
export function rateErrorOf({ rateKind, ratePercent }: RateFormValues): string | undefined {
  if (rateKind === 'none') return undefined;
  if (ratePercent.trim() === '') return 'Informe o percentual da taxa';
  const percent = parsePercent(ratePercent);
  if (percent === null) return 'Use só o número, com até duas casas: 12,5';
  const maxPercent = rateKind === 'cdi_percent' ? MAX_CDI_PERCENT : MAX_ANNUAL_PERCENT;
  if (percent > 0 && percent <= maxPercent) return undefined;
  return `Use um percentual maior que zero e até ${String(maxPercent)}`;
}

export function isSameRate(first: ContractedRate | null, second: ContractedRate | null): boolean {
  return (
    first?.indexer === second?.indexer &&
    first?.indexerPercent === second?.indexerPercent &&
    first?.fixedAnnualPercent === second?.fixedAnnualPercent
  );
}
