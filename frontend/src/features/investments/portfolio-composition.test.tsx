import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HideValuesProvider } from '@/components/hide-values-provider';

import { group, position } from '../../../test/helpers/investments';
import { stubViewport } from '../../../test/helpers/match-media';
import { PortfolioComposition } from './portfolio-composition';

const RENDA_FIXA = {
  ...group('FIXED_INCOME', [position({ institutionName: 'Nubank', balanceCents: 150000 })]),
  percent: 75,
};
const FUNDOS = {
  ...group('MUTUAL_FUND', [
    position({ institutionName: 'Nubank', balanceCents: 10000 }),
    position({ institutionName: 'INCO', balanceCents: 40000 }),
  ]),
  percent: 25,
};
const SLICE_NAMES = ['Renda fixa', 'Fundos'];
const FUNDOS_HIGHLIGHTED = {
  middle: '25%Fundos',
  thickSlices: ['Fundos'],
  dimmedSlices: ['Renda fixa'],
  dimmedRows: ['Renda fixa'],
};
const NOTHING_HIGHLIGHTED = { middle: null, thickSlices: [], dimmedSlices: [], dimmedRows: [] };
/** Os dois lugares em que se aponta para uma fatia: no anel e na linha dela na legenda. */
const POINTING_PLACES: [string, (name: string) => Element][] = [
  ['slice', ringSlice],
  ['legend_row', legendRow],
];

function renderComposition(groups = [RENDA_FIXA, FUNDOS]) {
  return render(
    <HideValuesProvider>
      <PortfolioComposition groups={groups} />
    </HideValuesProvider>,
  );
}

function legend() {
  return screen.getAllByRole('listitem').map((row) => row.textContent);
}

function legendRow(name: string): HTMLElement {
  const row = screen.getAllByRole('listitem').find((item) => within(item).queryByText(name));
  if (!row) throw new Error(`Teste: sem a linha ${name} na legenda`);
  return row;
}

function ringSlices() {
  return [...screen.getByRole('img').querySelectorAll('circle')];
}

/** A fatia de um nome: o anel segue a ordem da legenda. */
function ringSlice(name: string): Element {
  const slice = ringSlices()[screen.getAllByRole('listitem').indexOf(legendRow(name))];
  if (!slice) throw new Error(`Teste: sem a fatia ${name} no anel`);
  return slice;
}

function strokes() {
  return ringSlices().map((slice) => slice.getAttribute('stroke-dasharray'));
}

function thicknessOf(name: string): number {
  return Number(ringSlice(name).getAttribute('stroke-width'));
}

function isDimmed(part: Element): boolean {
  return part.classList.contains('opacity-35');
}

/** Tudo o que o destaque muda: o meio do anel, a fatia mais grossa e o que fica apagado. */
function highlightOnScreen() {
  const restingThickness = Math.min(...SLICE_NAMES.map(thicknessOf));
  return {
    middle: screen.getByRole('img').nextElementSibling?.textContent ?? null,
    thickSlices: SLICE_NAMES.filter((name) => thicknessOf(name) > restingThickness),
    dimmedSlices: SLICE_NAMES.filter((name) => isDimmed(ringSlice(name))),
    dimmedRows: SLICE_NAMES.filter((name) => isDimmed(legendRow(name))),
  };
}

/** Um IntersectionObserver que só avisa quando o teste manda; o jsdom não tem nenhum. */
function stubOffScreen(): { scrollIntoView: () => void } {
  let notify: IntersectionObserverCallback | undefined;
  class OffScreenObserver {
    constructor(callback: IntersectionObserverCallback) {
      notify = callback;
    }
    observe = (): void => undefined;
    disconnect = (): void => undefined;
  }
  vi.stubGlobal('IntersectionObserver', OffScreenObserver);
  const observer = { disconnect: () => undefined } as unknown as IntersectionObserver;
  const entry = { isIntersecting: true } as unknown as IntersectionObserverEntry;
  return { scrollIntoView: () => act(() => notify?.([entry], observer)) };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PortfolioComposition charts', () => {
  it('should_show_only_the_chart_by_type_when_the_card_opens', () => {
    // Arrange / Act
    renderComposition();
    // Assert
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Composição por tipo: Renda fixa 75%, Fundos 25%',
    );
    expect(legend()).toEqual(['Renda fixaR$ 1.500,0075%', 'FundosR$ 500,0025%']);
  });

  it('should_switch_to_the_chart_by_institution_when_the_user_picks_it', async () => {
    // Arrange
    renderComposition();
    // Act
    await userEvent.click(screen.getByRole('radio', { name: 'Instituição' }));
    // Assert
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Composição por instituição: Nubank 80%, INCO 20%',
    );
    expect(legend()).toEqual(['NubankR$ 1.600,0080%', 'INCOR$ 400,0020%']);
  });

  it('should_go_back_to_the_chart_by_type_when_the_user_picks_it_again', async () => {
    // Arrange
    renderComposition();
    await userEvent.click(screen.getByRole('radio', { name: 'Instituição' }));
    // Act
    await userEvent.click(screen.getByRole('radio', { name: 'Tipo' }));
    // Assert
    expect(screen.getByRole('img')).toHaveAccessibleName(/^Composição por tipo/);
  });
});

describe('PortfolioComposition highlight', () => {
  it.each(POINTING_PLACES)(
    'should_highlight_the_slice_and_dim_the_others_when_the_mouse_is_over_the_%s',
    async (_place, partOf) => {
      // Arrange
      renderComposition();
      // Act
      await userEvent.hover(partOf('Fundos'));
      // Assert
      expect(highlightOnScreen()).toEqual(FUNDOS_HIGHLIGHTED);
    },
  );

  it.each(POINTING_PLACES)(
    'should_go_back_to_normal_when_the_mouse_leaves_the_%s',
    async (_place, partOf) => {
      // Arrange
      renderComposition();
      await userEvent.hover(partOf('Fundos'));
      // Act
      await userEvent.unhover(partOf('Fundos'));
      // Assert
      expect(highlightOnScreen()).toEqual(NOTHING_HIGHLIGHTED);
    },
  );

  it.each(POINTING_PLACES)(
    'should_give_the_same_highlight_when_the_%s_is_tapped',
    async (_place, partOf) => {
      // Arrange
      renderComposition();
      // Act
      await userEvent.pointer({ keys: '[TouchA]', target: partOf('Fundos') });
      // Assert
      expect(highlightOnScreen()).toEqual(FUNDOS_HIGHLIGHTED);
    },
  );

  it.each(POINTING_PLACES)(
    'should_go_back_to_normal_when_the_%s_is_tapped_again',
    async (_place, partOf) => {
      // Arrange
      renderComposition();
      await userEvent.pointer({ keys: '[TouchA]', target: partOf('Fundos') });
      // Act
      await userEvent.pointer({ keys: '[TouchA]', target: partOf('Fundos') });
      // Assert
      expect(highlightOnScreen()).toEqual(NOTHING_HIGHLIGHTED);
    },
  );

  it('should_drop_the_highlight_when_the_chart_changes', async () => {
    // Arrange
    renderComposition();
    await userEvent.pointer({ keys: '[TouchA]', target: legendRow('Fundos') });
    // Act
    await userEvent.click(screen.getByRole('radio', { name: 'Instituição' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Tipo' }));
    // Assert
    expect(screen.getAllByText('Fundos')).toHaveLength(1);
  });
});

describe('PortfolioComposition entrance', () => {
  it('should_keep_the_ring_closed_when_it_is_still_off_screen', () => {
    // Arrange
    stubOffScreen();
    // Act
    renderComposition();
    // Assert
    expect(strokes()).toEqual(['0 100', '0 100']);
  });

  it('should_open_the_ring_when_it_comes_into_view', () => {
    // Arrange
    const { scrollIntoView } = stubOffScreen();
    renderComposition();
    // Act
    scrollIntoView();
    // Assert
    expect(strokes()).not.toContain('0 100');
  });

  it('should_draw_the_ring_at_once_when_the_system_asks_for_less_motion', () => {
    // Arrange
    stubOffScreen();
    stubViewport({ prefersReducedMotion: true });
    // Act
    renderComposition();
    // Assert
    expect(strokes()).not.toContain('0 100');
  });
});
