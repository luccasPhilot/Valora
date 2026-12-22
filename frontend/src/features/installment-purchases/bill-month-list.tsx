import { ValueRow } from '@/components/cards/value-row';
import { Money } from '@/components/money';

import { billLabel } from './purchase-labels';

interface BillMonth {
  /** Dia 1 do mês da fatura. */
  readonly month: string;
  readonly totalCents: number;
  readonly isEstimated?: boolean;
}

/**
 * O valor das parcelas em cada fatura, uma linha por mês. Sem barras: parcelas costumam ter valores
 * iguais, e todas ficariam cheias.
 */
export function BillMonthList({ months }: { months: readonly BillMonth[] }) {
  return (
    <ul className="divide-y divide-border">
      {months.map(({ month, totalCents, isEstimated }) => (
        <ValueRow
          key={month}
          title={billLabel(month)}
          subtitle={isEstimated ? 'estimada' : undefined}
          value={<Money cents={totalCents} />}
        />
      ))}
    </ul>
  );
}
