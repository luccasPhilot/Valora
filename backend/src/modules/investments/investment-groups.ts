import { z } from 'zod';

import { percentWithOneDecimal } from '../../shared/percent.js';
import type { ContractedRate } from './contracted-rate.js';

export const investmentSourceSchema = z.enum(['open_finance', 'manual']);
export type InvestmentSource = z.infer<typeof investmentSourceSchema>;

export interface InvestmentPosition {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly subtype: string | null;
  readonly balanceCents: number;
  readonly institutionName: string;
  readonly source: InvestmentSource;
  /** Dia do último valor informado; só em posição manual. */
  readonly balanceUpdatedOn: string | null;
  // Daqui para baixo, nulo = o banco não mandou ou o usuário não digitou.
  readonly contractedRate: ContractedRate | null;
  /** Rentabilidade dos 12 últimos meses, que os fundos trazem no lugar da taxa. */
  readonly lastTwelveMonthsPercent: number | null;
  readonly appliedCents: number | null;
  readonly grossCents: number | null;
  readonly incomeTaxCents: number | null;
  readonly iofCents: number | null;
  readonly purchaseDate: string | null;
  readonly dueDate: string | null;
  readonly issuerName: string | null;
  readonly paysCoupon: boolean | null;
}

export interface InvestmentItem extends InvestmentPosition {
  /** Fatia do total, com uma casa decimal. */
  readonly percent: number;
}

export interface InvestmentGroup {
  readonly type: string;
  readonly totalCents: number;
  readonly percent: number;
  readonly items: InvestmentItem[];
}

export interface InvestmentOverview {
  readonly totals: {
    readonly totalCents: number;
    readonly positionsCount: number;
    /** Posições com saldo zero (resgatadas): não entram na lista. */
    readonly closedCount: number;
  };
  readonly groups: InvestmentGroup[];
}

export function sumBalances(
  positions: readonly Pick<InvestmentPosition, 'balanceCents'>[],
): number {
  return positions.reduce((sum, { balanceCents }) => sum + balanceCents, 0);
}

function compareItems(first: InvestmentPosition, second: InvestmentPosition): number {
  return (
    second.balanceCents - first.balanceCents ||
    first.name.localeCompare(second.name, 'pt-BR') ||
    first.id.localeCompare(second.id)
  );
}

function groupByType(positions: readonly InvestmentPosition[]): Map<string, InvestmentPosition[]> {
  const grouped = new Map<string, InvestmentPosition[]>();
  for (const position of positions) {
    grouped.set(position.type, [...(grouped.get(position.type) ?? []), position]);
  }
  return grouped;
}

/** Agrupa as posições por tipo, com totais e percentuais. Posições zeradas só entram na contagem. */
export function groupInvestments(positions: readonly InvestmentPosition[]): InvestmentOverview {
  const openPositions = positions.filter(({ balanceCents }) => balanceCents !== 0);
  const totalCents = sumBalances(openPositions);
  const groups = [...groupByType(openPositions)].map(([type, members]) => ({
    type,
    totalCents: sumBalances(members),
    percent: percentWithOneDecimal(sumBalances(members), totalCents),
    items: [...members].sort(compareItems).map((member) => ({
      ...member,
      percent: percentWithOneDecimal(member.balanceCents, totalCents),
    })),
  }));
  groups.sort(
    (first, second) =>
      second.totalCents - first.totalCents || first.type.localeCompare(second.type),
  );
  return {
    totals: {
      totalCents,
      positionsCount: openPositions.length,
      closedCount: positions.length - openPositions.length,
    },
    groups,
  };
}
