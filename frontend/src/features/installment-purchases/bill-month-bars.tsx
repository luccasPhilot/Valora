import { Money } from '@/components/money';

import { billLabel } from './purchase-labels';

const FULL_PERCENT = 100;

interface BillMonth {
  /** Dia 1 do mês da fatura. */
  readonly month: string;
  readonly totalCents: number;
  readonly isEstimated?: boolean;
}

// A lista de barras numa cor só do Design System ("Gastos por categoria"): a barra de cada mês é
// proporcional ao maior mês da lista.
function barPercentOf(month: BillMonth, months: readonly BillMonth[]): number {
  const largestCents = Math.max(...months.map((entry) => entry.totalCents));
  return Math.round((month.totalCents / largestCents) * FULL_PERCENT);
}

/** O valor das parcelas em cada fatura, uma barra por mês. */
export function BillMonthBars({ months }: { months: readonly BillMonth[] }) {
  return (
    <ul className="space-y-3">
      {months.map((month) => (
        <li key={month.month} className="space-y-1.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-sm">
              {billLabel(month.month)}
              {month.isEstimated ? (
                <span className="text-xs text-muted-foreground"> estimada</span>
              ) : null}
            </span>
            <span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
              <Money cents={month.totalCents} />
            </span>
          </span>
          <span className="block h-2 rounded-full bg-track" aria-hidden="true">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${String(barPercentOf(month, months))}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
