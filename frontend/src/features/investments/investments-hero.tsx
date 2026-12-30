import { TrendingUp } from 'lucide-react';

import { DataCard } from '@/components/cards/data-card';
import { Metric } from '@/components/cards/metric';
import { TonedMoney } from '@/components/toned-money';
import type { Investments } from '@/lib/api/investments';

import { InlineTerms } from './inline-terms';
import { describeMarketRates, describePositions } from './investment-labels';
import { PortfolioComposition } from './portfolio-composition';
import { PortfolioReturns } from './portfolio-returns';

interface InvestmentsHeroProps {
  investments: Investments;
}

function countInstitutions(groups: Investments['groups']): number {
  const names = groups.flatMap(({ items }) => items.map(({ institutionName }) => institutionName));
  return new Set(names).size;
}

/** Nível 1 da tela: o total, quanto ele rende, como se divide e os índices que explicam a taxa. */
export function InvestmentsHero({ investments }: InvestmentsHeroProps) {
  const { totals, groups } = investments;
  const marketRates = describeMarketRates(investments.marketRates);
  return (
    <DataCard title="Investimentos" tier="hero" icon={TrendingUp} className="gap-5">
      <Metric
        size="display"
        value={<TonedMoney cents={totals.totalCents} kind="balance" />}
        caption={describePositions(totals.positionsCount, countInstitutions(groups))}
      />
      <PortfolioReturns {...totals} />
      <PortfolioComposition groups={groups} />
      {marketRates.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          <InlineTerms terms={marketRates} />
        </p>
      ) : null}
    </DataCard>
  );
}
