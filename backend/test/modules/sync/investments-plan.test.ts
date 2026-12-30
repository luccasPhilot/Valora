import { describe, expect, it } from 'vitest';

import {
  planInvestments,
  type StoredPosition,
} from '../../../src/modules/sync/investments-plan.js';
import type { SyncedInvestment } from '../../../src/modules/sync/sync.types.js';

const HELD_FROM = '2026-12-25';

function stored(id: string, overrides: Partial<StoredPosition> = {}): StoredPosition {
  return {
    id: `row-${id}`,
    pluggyInvestmentId: id,
    name: `CDB ${id}`,
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    purchaseDate: '2026-12-07',
    dueDate: '2028-11-27',
    balanceCents: 1000,
    heldFrom: null,
    ...overrides,
  };
}

function returned(
  id: string,
  balanceCents: number,
  overrides: Partial<SyncedInvestment> = {},
): SyncedInvestment {
  return {
    pluggyInvestmentId: id,
    name: `CDB ${id}`,
    type: 'FIXED_INCOME',
    subtype: 'CDB',
    balanceCents,
    unitPrice: null,
    raw: {},
    appliedCents: null,
    grossCents: null,
    incomeTaxCents: null,
    iofCents: null,
    indexer: null,
    indexerPercent: null,
    fixedAnnualPercent: null,
    lastTwelveMonthsPercent: null,
    purchaseDate: '2026-12-07',
    dueDate: '2028-11-27',
    issuerName: null,
    paysCoupon: null,
    ...overrides,
  };
}

/** O plano só com os ids, na ordem das posições. */
function plan(
  storedPositions: StoredPosition[],
  returnedInvestments: SyncedInvestment[],
  isCollectionComplete = true,
) {
  const { toSave, toHoldIds, toZeroIds } = planInvestments({
    stored: storedPositions,
    returned: returnedInvestments,
    isCollectionComplete,
  });
  return {
    save: toSave.map(({ pluggyInvestmentId }) => pluggyInvestmentId),
    hold: toHoldIds,
    zero: toZeroIds,
  };
}

describe('planInvestments: manter ou zerar', () => {
  it('should_save_everything_when_all_positions_come_with_balance', () => {
    // Arrange
    const positions = [stored('a'), stored('b')];
    // Act
    const result = plan(positions, [returned('a', 1100), returned('b', 900)]);
    // Assert
    expect(result).toEqual({ save: ['a', 'b'], hold: [], zero: [] });
  });

  it('should_zero_the_vanished_ones_when_another_old_position_comes_with_balance', () => {
    // Arrange
    const positions = [stored('a'), stored('withdrawn'), stored('absent')];
    // Act
    const result = plan(positions, [returned('a', 1100), returned('withdrawn', 0)]);
    // Assert
    expect(result).toEqual({ save: ['a', 'withdrawn'], hold: [], zero: ['row-absent'] });
  });

  it('should_hold_every_old_position_when_only_a_new_one_comes_with_balance', () => {
    // Arrange
    const positions = [stored('withdrawn'), stored('absent')];
    // Act
    const result = plan(positions, [returned('withdrawn', 0), returned('new', 500)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: ['row-withdrawn', 'row-absent'], zero: [] });
  });

  it('should_leave_the_held_ones_alone_when_the_new_position_comes_again_the_next_day', () => {
    // Arrange
    const positions = [stored('held', { heldFrom: HELD_FROM }), stored('new')];
    // Act
    const result = plan(positions, [returned('held', 0), returned('new', 510)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: [], zero: [] });
  });

  it('should_save_only_the_held_ones_that_came_back_when_the_others_are_still_missing', () => {
    // Arrange
    const positions = ['back', 'missing'].map((id) => stored(id, { heldFrom: HELD_FROM }));
    // Act
    const result = plan(positions, [returned('back', 1200), returned('missing', 0)]);
    // Assert
    expect(result).toEqual({ save: ['back'], hold: [], zero: [] });
  });

  it('should_save_the_already_zeroed_ones_when_the_others_are_held', () => {
    // Arrange
    const positions = [stored('funded'), stored('old', { balanceCents: 0 })];
    // Act
    const result = plan(positions, [returned('funded', 0), returned('old', 0)]);
    // Assert
    expect(result).toEqual({ save: ['old'], hold: ['row-funded'], zero: [] });
  });

  it('should_change_nothing_when_an_incomplete_collection_comes_empty', () => {
    // Arrange
    const positions = [stored('a'), stored('b')];
    // Act
    const result = plan(positions, [], false);
    // Assert
    expect(result).toEqual({ save: [], hold: [], zero: [] });
  });

  it('should_ignore_the_absent_one_when_the_collection_is_incomplete', () => {
    // Arrange
    const positions = [stored('a'), stored('absent')];
    // Act
    const result = plan(positions, [returned('a', 1100)], false);
    // Assert
    expect(result).toEqual({ save: ['a'], hold: [], zero: [] });
  });

  it('should_hold_the_withdrawn_ones_when_the_collection_is_incomplete_and_nothing_came_back', () => {
    // Arrange
    const positions = [stored('withdrawn'), stored('absent')];
    // Act
    const result = plan(positions, [returned('withdrawn', 0)], false);
    // Assert
    expect(result).toEqual({ save: [], hold: ['row-withdrawn'], zero: [] });
  });
});

describe('planInvestments: a mesma posição com outro id', () => {
  const TITLE = { name: 'CDB Inter' };

  it('should_zero_the_held_one_when_the_same_title_comes_with_another_id', () => {
    // Arrange
    const positions = [stored('old', { ...TITLE, heldFrom: HELD_FROM })];
    // Act
    const result = plan(positions, [returned('new', 1000, TITLE)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: [], zero: ['row-old'] });
  });

  it('should_save_the_old_one_as_zero_when_both_ids_come_in_the_same_response', () => {
    // Arrange
    const positions = [stored('old', TITLE)];
    // Act
    const result = plan(positions, [returned('old', 0, TITLE), returned('new', 1000, TITLE)]);
    // Assert
    expect(result).toEqual({ save: ['old', 'new'], hold: [], zero: [] });
  });

  it('should_hold_the_old_one_when_the_new_title_has_the_same_name_and_another_date', () => {
    // Arrange
    const positions = [stored('old', TITLE)];
    const boughtLater = { ...TITLE, purchaseDate: '2026-12-22', dueDate: '2028-12-12' };
    // Act
    const result = plan(positions, [returned('new', 500, boughtLater)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: ['row-old'], zero: [] });
  });

  it('should_zero_the_held_fund_when_neither_side_has_dates', () => {
    // Arrange
    const fund = { name: 'Fundo', type: 'MUTUAL_FUND', purchaseDate: null, dueDate: null };
    const positions = [stored('old', { ...fund, heldFrom: HELD_FROM })];
    // Act
    const result = plan(positions, [returned('new', 1000, fund)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: [], zero: ['row-old'] });
  });

  it('should_keep_both_held_when_only_one_of_two_equal_titles_comes_with_another_id', () => {
    // Arrange
    const positions = ['one', 'two'].map((id) => stored(id, { ...TITLE, heldFrom: HELD_FROM }));
    // Act
    const result = plan(positions, [returned('new', 1000, TITLE)]);
    // Assert
    expect(result).toEqual({ save: ['new'], hold: [], zero: [] });
  });
});
