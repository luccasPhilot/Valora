import { describe, expect, it } from 'vitest';

import { group, position } from '../../../test/helpers/investments';
import {
  colorOfType,
  type CompositionSlice,
  ringArcs,
  ringColors,
  ringStrokes,
  slicesByInstitution,
  slicesByType,
} from './composition';

function holding(institutionName: string, balanceCents: number) {
  return position({ institutionName, balanceCents });
}

function slices(...totals: number[]): CompositionSlice[] {
  return totals.map((totalCents, index) => ({
    id: String(index),
    label: String(index),
    totalCents,
    percent: 0,
    color: '',
  }));
}

function summaryOf(composition: readonly CompositionSlice[]) {
  return composition.map(({ label, totalCents, percent }) => [label, totalCents, percent]);
}

describe('slicesByType', () => {
  it('should_keep_the_order_and_the_share_of_the_api_when_there_are_several_types', () => {
    // Arrange
    const groups = [
      { ...group('FIXED_INCOME', [holding('Nubank', 150000)]), percent: 75 },
      { ...group('MUTUAL_FUND', [holding('Nubank', 50000)]), percent: 25 },
    ];
    // Act
    const composition = slicesByType(groups);
    // Assert
    expect(summaryOf(composition)).toEqual([
      ['Renda fixa', 150000, 75],
      ['Fundos', 50000, 25],
    ]);
  });

  it('should_leave_a_type_out_when_its_total_is_not_positive', () => {
    // Arrange
    const groups = [
      group('FIXED_INCOME', [holding('Nubank', 150000)]),
      group('EQUITY', [holding('Nubank', -10)]),
    ];
    // Act
    const composition = slicesByType(groups);
    // Assert
    expect(composition.map(({ id }) => id)).toEqual(['FIXED_INCOME']);
  });
});

describe('slicesByInstitution', () => {
  it('should_add_up_every_type_when_the_institution_has_more_than_one', () => {
    // Arrange
    const groups = [
      group('FIXED_INCOME', [holding('Nubank', 100000)]),
      group('MUTUAL_FUND', [
        position({ institutionName: 'INCO', balanceCents: 50000, source: 'manual' }),
        holding('Nubank', 50000),
      ]),
    ];
    // Act
    const composition = slicesByInstitution(groups);
    // Assert
    expect(summaryOf(composition)).toEqual([
      ['Nubank', 150000, 75],
      ['INCO', 50000, 25],
    ]);
  });

  it('should_put_the_largest_first_when_the_api_sends_a_smaller_one_before', () => {
    // Arrange
    const groups = [group('EQUITY', [holding('A', 100), holding('C', 300), holding('B', 300)])];
    // Act
    const composition = slicesByInstitution(groups);
    // Assert
    expect(composition.map(({ label }) => label)).toEqual(['B', 'C', 'A']);
  });
});

describe('ringColors', () => {
  it.each([
    [2, ['1', '2']],
    [3, ['1', '2', '4']],
    [6, ['1', '2', '3', '4', '5', '6']],
    [9, ['1', '2', '3', '4', '5', '8', '7', '6', 'other']],
  ])('should_choose_the_palette_slots_for_the_ring_when_there_are_%i_slices', (count, slots) => {
    // Arrange & Act
    const colors = ringColors(count);
    // Assert
    expect(colors).toEqual(slots.map((slot) => `var(--chart-${slot})`));
  });
});

describe('colorOfType', () => {
  it('should_match_the_slice_and_fall_back_to_gray_when_the_type_has_no_slice', () => {
    // Arrange
    const composition = slicesByType([
      group('FIXED_INCOME', [holding('Nubank', 100)]),
      group('EQUITY', [holding('Nubank', 0)]),
    ]);
    // Act
    const colors = ['FIXED_INCOME', 'EQUITY'].map((type) => colorOfType(composition, type));
    // Assert
    expect(colors).toEqual(['var(--chart-1)', 'var(--chart-other)']);
  });
});

describe('ringArcs', () => {
  it('should_give_each_slice_its_share_of_the_turn_when_none_is_too_small', () => {
    // Arrange & Act
    const arcs = ringArcs(slices(5000, 3000, 2000));
    // Assert
    expect(arcs.map(({ start, length }) => [start, length])).toEqual([
      [0, 50],
      [50, 30],
      [80, 20],
    ]);
  });

  it('should_still_draw_a_tiny_slice_and_close_the_turn_when_it_has_a_tenth_of_a_percent', () => {
    // Arrange & Act
    const [largest, tiny] = ringArcs(slices(99900, 100));
    // Assert
    expect(tiny?.length).toBeGreaterThan(1);
    expect(tiny?.start).toBeCloseTo(largest?.length ?? 0);
    expect((largest?.length ?? 0) + (tiny?.length ?? 0)).toBeCloseTo(100);
  });
});

describe('ringStrokes', () => {
  it('should_leave_the_same_gap_on_both_sides_of_every_slice_when_the_ring_is_open', () => {
    // Arrange & Act
    const strokes = ringStrokes(slices(5000, 3000, 2000), { arcCount: 3, isOpen: true });
    // Assert
    expect(strokes.map(({ start, length }) => [start, length])).toEqual([
      [0.25, 49.5],
      [50.25, 29.5],
      [80.25, 19.5],
    ]);
  });

  it('should_close_the_whole_turn_when_there_is_only_one_slice', () => {
    // Arrange & Act
    const [stroke] = ringStrokes(slices(5000), { arcCount: 1, isOpen: true });
    // Assert
    expect([stroke?.start, stroke?.length]).toEqual([0, 100]);
  });

  it('should_keep_every_slice_closed_at_the_top_when_the_ring_has_not_opened', () => {
    // Arrange & Act
    const strokes = ringStrokes(slices(5000, 5000), { arcCount: 2, isOpen: false });
    // Assert
    expect(strokes.map(({ id, start, length }) => [id, start, length])).toEqual([
      ['0', 0, 0],
      ['1', 0, 0],
    ]);
  });

  it('should_close_the_spare_arcs_at_the_end_when_the_other_chart_has_more_slices', () => {
    // Arrange & Act
    const strokes = ringStrokes(slices(5000), { arcCount: 3, isOpen: true });
    // Assert
    expect(strokes.map(({ id, start, length }) => [id, start, length])).toEqual([
      ['0', 0, 100],
      [null, 100, 0],
      [null, 100, 0],
    ]);
  });
});
