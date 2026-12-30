import type { ReactNode } from 'react';

import { Metric } from '@/components/cards/metric';
import { TonedMoney } from '@/components/toned-money';
import type { Investments } from '@/lib/api/investments';
import { formatPercent } from '@/lib/format';

import { GainPercent } from './gain-percent';
import { InlineTerms } from './inline-terms';
import { describeAnnualRate } from './investment-labels';

const FULL_PERCENT = 100;

interface ReturnFigureProps {
  /** Só para leitor de tela: à vista, o "a.a." e o "desde a aplicação" já dizem o que o número é. */
  label: string;
  value: ReactNode;
  caption: ReactNode;
  coveragePercent: number;
}

function ReturnFigure({ label, value, caption, coveragePercent }: ReturnFigureProps) {
  return (
    <div className="min-w-0">
      <dt className="sr-only">{label}</dt>
      <dd>
        <Metric size="md" value={value} caption={caption} />
        {coveragePercent < FULL_PERCENT ? (
          <p className="text-sm text-muted-foreground">
            Considera {formatPercent(coveragePercent / FULL_PERCENT)} da carteira
          </p>
        ) : null}
      </dd>
    </div>
  );
}

function annualContextTerms(cdiPercent: number | null): string[] {
  if (cdiPercent === null) return ['Bruto'];
  return [`${formatPercent(cdiPercent / FULL_PERCENT)} do CDI`, 'Bruto'];
}

/** Quanto a carteira rende por ano e quanto já rendeu. O número que não dá para calcular não aparece. */
export function PortfolioReturns({ annualRate, gain }: Investments['totals']) {
  if (annualRate === null && gain === null) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {annualRate ? (
        <ReturnFigure
          label="Rende por ano"
          value={describeAnnualRate(annualRate.percent)}
          caption={<InlineTerms terms={annualContextTerms(annualRate.cdiPercent)} />}
          coveragePercent={annualRate.coveragePercent}
        />
      ) : null}
      {gain ? (
        <ReturnFigure
          label="Já rendeu"
          value={<TonedMoney cents={gain.cents} kind="result" isSigned />}
          caption={
            <>
              <GainPercent percent={gain.percent} /> desde a aplicação
            </>
          }
          coveragePercent={gain.coveragePercent}
        />
      ) : null}
    </dl>
  );
}
