import type { InvestmentGroup, InvestmentItem } from '@/lib/api/investments';

export interface RankedPosition extends InvestmentItem {
  readonly type: string;
}

/** As maiores posições de todos os tipos, da maior para a menor (só escolha e ordem; nada é recalculado). */
export function topPositions(groups: readonly InvestmentGroup[], count: number): RankedPosition[] {
  return groups
    .flatMap((group) => group.items.map((item) => ({ ...item, type: group.type })))
    .sort((first, second) => second.balanceCents - first.balanceCents)
    .slice(0, count);
}
