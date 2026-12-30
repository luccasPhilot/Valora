import { describe, expect, it } from 'vitest';

import type { InvestmentGroup } from '@/lib/api/investments';

import { NO_POSITION_RETURNS } from '../../../test/helpers/investments';
import { topPositions } from './investment-view';

function group(
  type: string,
  totalCents: number,
  balances: number[] = [totalCents],
): InvestmentGroup {
  return {
    type,
    totalCents,
    percent: 0,
    items: balances.map((balanceCents, index) => ({
      id: `${type}-${String(index)}`,
      name: `${type} ${String(index)}`,
      subtype: null,
      balanceCents,
      percent: 0,
      institutionName: 'Banco',
      source: 'open_finance',
      balanceUpdatedOn: null,
      ...NO_POSITION_RETURNS,
    })),
  };
}

describe('topPositions', () => {
  it('should_return_the_largest_positions_across_groups_in_descending_order', () => {
    // Arrange
    const groups = [group('A', 300, [100, 200]), group('B', 500, [500])];
    // Act
    const top = topPositions(groups, 2);
    // Assert
    expect(top.map(({ balanceCents, type }) => [type, balanceCents])).toEqual([
      ['B', 500],
      ['A', 200],
    ]);
  });

  it('should_return_everything_when_there_are_fewer_positions_than_the_limit', () => {
    // Arrange & Act
    const top = topPositions([group('A', 100)], 5);
    // Assert
    expect(top).toHaveLength(1);
  });
});
