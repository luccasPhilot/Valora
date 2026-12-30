import { cn } from 'cn';
import { useState } from 'react';

import { Money } from '@/components/money';
import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control';
import type { InvestmentGroup } from '@/lib/api/investments';
import { formatPercent } from '@/lib/format';

import { type CompositionSlice, slicesByInstitution, slicesByType } from './composition';
import { CompositionRing } from './composition-ring';
import { type SliceHighlight, useSliceHighlight } from './use-slice-highlight';

const FULL_PERCENT = 100;

type CompositionView = 'type' | 'institution';

const VIEW_OPTIONS: readonly SegmentedOption<CompositionView>[] = [
  { value: 'type', label: 'Tipo' },
  { value: 'institution', label: 'Instituição' },
];

const VIEW_NAMES: Readonly<Record<CompositionView, string>> = {
  type: 'por tipo',
  institution: 'por instituição',
};

function describeComposition(view: CompositionView, slices: readonly CompositionSlice[]): string {
  const shares = slices.map(
    ({ label, percent }) => `${label} ${formatPercent(percent / FULL_PERCENT)}`,
  );
  return `Composição ${VIEW_NAMES[view]}: ${shares.join(', ')}`;
}

interface CompositionLegendProps {
  slices: readonly CompositionSlice[];
  highlight: SliceHighlight;
}

/** Em coluna estreita o valor desce para baixo do nome, para uma palavra comprida não quebrar no meio. */
function CompositionLegend({ slices, highlight }: CompositionLegendProps) {
  const isHighlighting = slices.some(({ id }) => id === highlight.highlightedId);
  return (
    <ul
      className="@container animate-in duration-200 fade-in motion-reduce:animate-none"
      {...highlight.areaProps}
    >
      {slices.map(({ id, label, totalCents, percent, color }) => (
        <li
          key={id}
          className={cn(
            'flex items-baseline gap-3 py-1 text-sm transition-opacity duration-200 ease-out motion-reduce:transition-none',
            isHighlighting && id !== highlight.highlightedId && 'opacity-35',
          )}
          {...highlight.slicePropsOf(id)}
        >
          <span
            className="size-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-1 flex-col @2xs:flex-row @2xs:items-baseline @2xs:justify-between @2xs:gap-3">
            <span className="min-w-0 break-words">{label}</span>
            <span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
              <Money cents={totalCents} />
            </span>
          </span>
          <span className="w-12 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {formatPercent(percent / FULL_PERCENT)}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface PortfolioCompositionProps {
  groups: readonly InvestmentGroup[];
}

/**
 * Como o total se divide, um gráfico por vez: por tipo ou por instituição. O botão troca o gráfico e
 * fica sempre no mesmo lugar: só a legenda, embaixo dele, muda de tamanho.
 */
export function PortfolioComposition({ groups }: PortfolioCompositionProps) {
  const [view, setView] = useState<CompositionView>('type');
  const highlight = useSliceHighlight();
  const slicesByView: Readonly<Record<CompositionView, CompositionSlice[]>> = {
    type: slicesByType(groups),
    institution: slicesByInstitution(groups),
  };
  const slices = slicesByView[view];

  function changeView(nextView: CompositionView) {
    highlight.clear();
    setView(nextView);
  }

  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-5 @md:grid-cols-[auto_minmax(0,1fr)] @md:grid-rows-[auto_1fr] @md:gap-y-3">
        <SegmentedControl
          label="Composição por"
          isLabelVisible={false}
          options={VIEW_OPTIONS}
          value={view}
          onChange={changeView}
          className="@md:col-start-2"
        />
        <CompositionRing
          label={describeComposition(view, slices)}
          slices={slices}
          arcCount={Math.max(slicesByView.type.length, slicesByView.institution.length)}
          highlight={highlight}
          className="mx-auto w-48 @md:col-start-1 @md:row-span-2 @md:row-start-1 @md:w-56"
        />
        <CompositionLegend key={view} slices={slices} highlight={highlight} />
      </div>
    </div>
  );
}
