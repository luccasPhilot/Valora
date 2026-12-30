import type { AmountToneKind } from '@/components/use-amount-tone';
import type { InvestmentItem } from '@/lib/api/investments';
import { formatDate, formatPercent } from '@/lib/format';

import type { InlineTerm } from './inline-terms';
import {
  describeAnnualRate,
  describeContractedRate,
  describeTwelveMonths,
} from './investment-labels';

const FULL_PERCENT = 100;
// Até 2 centavos de sobra é arredondamento do banco, não um desconto.
const ROUNDING_TOLERANCE_CENTS = 2;
// A inflação futura ninguém sabe: a taxa ao ano de um IPCA+ usa a que já passou.
const IPCA_NOTE = 'com o IPCA dos últimos 12 meses';

export interface StatementLine {
  readonly label: string;
  /** Com sinal: rendimento positivo, desconto negativo. */
  readonly cents: number;
  /** Rendimento negativo é uma perda, em vermelho; imposto e desconto sempre levam "−" e não são. */
  readonly kind: AmountToneKind;
}

function discountsOf(item: InvestmentItem, grossCents: number): StatementLine[] {
  const incomeTaxCents = item.incomeTaxCents ?? 0;
  const iofCents = item.iofCents ?? 0;
  const otherCents = grossCents - incomeTaxCents - iofCents - item.balanceCents;
  return [
    { label: 'Imposto de renda', cents: -incomeTaxCents },
    { label: 'IOF', cents: -iofCents },
    { label: 'Outros descontos', cents: otherCents > ROUNDING_TOLERANCE_CENTS ? -otherCents : 0 },
  ]
    .filter(({ cents }) => cents < 0)
    .map((discount) => ({ ...discount, kind: 'flow' }));
}

/** O que levou do valor aplicado ao valor líquido: o rendimento e os descontos que existem. */
export function statementLinesOf(item: InvestmentItem, appliedCents: number): StatementLine[] {
  const { grossCents, balanceCents } = item;
  // Sem o valor bruto não dá para separar os impostos: só se sabe quanto rendeu no fim.
  if (grossCents === null) {
    return [{ label: 'Rendimento', cents: balanceCents - appliedCents, kind: 'result' }];
  }
  return [
    { label: 'Rendimento bruto', cents: grossCents - appliedCents, kind: 'result' },
    ...discountsOf(item, grossCents),
  ];
}

export interface DetailFact {
  readonly label: string;
  readonly value: InlineTerm;
  /** Uma explicação curta, embaixo do valor. */
  readonly note?: string;
}

type LastTwelveMonths = NonNullable<InvestmentItem['lastTwelveMonths']>;

/** O que um fundo rendeu em 12 meses. Uma perda não se compara com o CDI: "−58,6% do CDI" não diz nada. */
function twelveMonthsFact({ percent, cdiPercent }: LastTwelveMonths): DetailFact {
  const fact = { label: 'Rendeu', value: describeTwelveMonths(percent) };
  if (cdiPercent === null || percent < 0) return fact;
  return { ...fact, note: `${formatPercent(cdiPercent / FULL_PERCENT)} do CDI` };
}

/** Os dados do contrato que o banco mandou, na ordem do painel. O que ele não manda não aparece. */
export function detailFactsOf(item: InvestmentItem, today: string): DetailFact[] {
  const { contractedRate, annualRatePercent, lastTwelveMonths, purchaseDate, dueDate } = item;
  return [
    contractedRate && { label: 'Taxa contratada', value: describeContractedRate(contractedRate) },
    annualRatePercent === null
      ? null
      : {
          label: 'Rende',
          value: describeAnnualRate(annualRatePercent),
          ...(contractedRate?.indexer === 'IPCA' ? { note: IPCA_NOTE } : {}),
        },
    lastTwelveMonths && twelveMonthsFact(lastTwelveMonths),
    purchaseDate === null ? null : { label: 'Comprado em', value: formatDate(purchaseDate) },
    dueDate === null
      ? null
      : { label: dueDate < today ? 'Venceu em' : 'Vence em', value: formatDate(dueDate) },
    item.issuerName === null ? null : { label: 'Emissor', value: item.issuerName },
  ].filter((fact) => fact !== null);
}
