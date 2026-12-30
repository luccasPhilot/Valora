import { CalendarRange, CreditCard, Layers } from 'lucide-react';

import { DataCard } from '@/components/cards/data-card';
import { Metric } from '@/components/cards/metric';
import { ValueRow } from '@/components/cards/value-row';
import { Money } from '@/components/money';
import type { InstallmentSummary } from '@/lib/api/installment-purchases';
import { formatMonth, formatPercent } from '@/lib/format';

import { BillMonthList } from './bill-month-list';
import { cardLabel } from './purchase-labels';

const PERCENT_TO_RATIO = 100;

function describeActive({ activeCount, lastMonth }: InstallmentSummary): string {
  const purchases = activeCount === 1 ? 'em 1 compra' : `em ${String(activeCount)} compras`;
  return lastMonth ? `${purchases} · última parcela em ${formatMonth(lastMonth)}` : purchases;
}

/** O que falta pagar, em quais faturas cai e quanto do limite de cada cartão as parcelas ocupam. */
export function CommitmentOverview({ summary }: { summary: InstallmentSummary }) {
  return (
    <div className="space-y-4">
      <DataCard title="Falta pagar em parcelas" tier="hero" icon={Layers}>
        <Metric
          size="display"
          value={<Money cents={summary.remainingCents} />}
          caption={describeActive(summary)}
        />
      </DataCard>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <DataCard title="Comprometido por mês" icon={CalendarRange} className="h-auto">
          {summary.months.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma parcela nas próximas faturas. O que falta é de fatura que já venceu.
            </p>
          ) : (
            <BillMonthList months={summary.months} />
          )}
        </DataCard>
        <DataCard title="Limite ocupado por parcelas" icon={CreditCard} className="h-auto">
          <ul className="divide-y divide-border">
            {summary.cards.map((card) => (
              <ValueRow
                key={card.id}
                title={cardLabel(card)}
                value={<Money cents={card.remainingCents} />}
                valueNote={
                  card.limitPercent === null
                    ? undefined
                    : `${formatPercent(card.limitPercent / PERCENT_TO_RATIO)} do limite`
                }
              />
            ))}
          </ul>
        </DataCard>
      </div>
    </div>
  );
}
