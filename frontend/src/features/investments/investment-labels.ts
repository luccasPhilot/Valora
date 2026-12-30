import {
  ChartPie,
  Coins,
  Ellipsis,
  FileText,
  Layers,
  type LucideIcon,
  PiggyBank,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';

import type { ContractedRate, InvestmentItem, MarketRates } from '@/lib/api/investments';
import { formatDate, formatMonthYear, formatPercent, formatRate } from '@/lib/format';

import { monthOf } from '../budgets/budget-months';
import type { InlineTerm } from './inline-terms';

const FULL_PERCENT = 100;
const OTHER_TYPE_LABEL = 'Outros';

interface TypeInfo {
  readonly label: string;
  readonly icon: LucideIcon;
}

const TYPES: Readonly<Record<string, TypeInfo>> = {
  FIXED_INCOME: { label: 'Renda fixa', icon: PiggyBank },
  MUTUAL_FUND: { label: 'Fundos', icon: ChartPie },
  EQUITY: { label: 'Ações', icon: TrendingUp },
  ETF: { label: 'ETFs', icon: Layers },
  SECURITY: { label: 'Títulos e previdência', icon: ShieldCheck },
  COE: { label: 'COE', icon: FileText },
  CRYPTO: { label: 'Criptomoedas', icon: Coins },
};

const OTHER_TYPE: TypeInfo = { label: OTHER_TYPE_LABEL, icon: Ellipsis };

const SUBTYPE_LABELS: Readonly<Record<string, string>> = {
  CDB: 'CDB',
  LCI: 'LCI',
  LCA: 'LCA',
  LC: 'LC',
  LIG: 'LIG',
  CRI: 'CRI',
  CRA: 'CRA',
  TREASURY: 'Tesouro Direto',
  DEBENTURE: 'Debênture',
  MULTIMARKET_FUND: 'Fundo multimercado',
  STOCK_FUND: 'Fundo de ações',
  FIXED_INCOME_FUND: 'Fundo de renda fixa',
  ETF_FUND: 'Fundo de ETFs',
  RETIREMENT: 'Previdência',
  PGBL: 'PGBL',
  VGBL: 'VGBL',
};

export function investmentTypeInfo(type: string): TypeInfo {
  return TYPES[type] ?? OTHER_TYPE;
}

/** "Tesouro Direto", "CDB"... Um código que o app não conhece vira texto legível ("Novo tipo"). */
export function investmentSubtypeLabel(subtype: string): string {
  const known = SUBTYPE_LABELS[subtype];
  if (known) return known;
  const readable = subtype.replaceAll('_', ' ').toLowerCase();
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

/** De onde é a posição: "CDB · Nubank", ou só a instituição quando não há subtipo. */
export function describeOrigin(item: InvestmentItem): string {
  if (item.subtype === null) return item.institutionName;
  return `${investmentSubtypeLabel(item.subtype)} · ${item.institutionName}`;
}

interface IndexerInfo {
  /** Sozinho, antes de uma taxa fixa: "Selic + 5%". */
  readonly name: string;
  /** Depois de um percentual: "100% da Selic". */
  readonly shareOf: string;
}

const INDEXERS: Readonly<Record<string, IndexerInfo>> = {
  CDI: { name: 'CDI', shareOf: 'do CDI' },
  SELIC: { name: 'Selic', shareOf: 'da Selic' },
  IPCA: { name: 'IPCA', shareOf: 'do IPCA' },
  IGPM: { name: 'IGP-M', shareOf: 'do IGP-M' },
  DOLAR: { name: 'Dólar', shareOf: 'do dólar' },
  EURO: { name: 'Euro', shareOf: 'do euro' },
};

/** "14,82% a.a.", de um percentual de 0 a 100. */
export function describeAnnualRate(annualPercent: number): string {
  return `${formatRate(annualPercent / FULL_PERCENT)} a.a.`;
}

/** A taxa como no contrato: "108% do CDI", "IPCA + 7,45%", "12,5% a.a.". */
export function describeContractedRate(rate: ContractedRate): string {
  if (rate.indexer === null) return describeAnnualRate(rate.fixedAnnualPercent);
  const { indexer, indexerPercent, fixedAnnualPercent } = rate;
  const { name, shareOf } = INDEXERS[indexer] ?? { name: indexer, shareOf: `de ${indexer}` };
  const share = `${formatRate(indexerPercent / FULL_PERCENT)} ${shareOf}`;
  if (fixedAnnualPercent === null) return share;
  const base = indexerPercent === FULL_PERCENT ? name : share;
  return `${base} + ${formatRate(fixedAnnualPercent / FULL_PERCENT)}`;
}

/** "Vence em set. 2029" e, passado o dia, "Venceu em set. 2029". As datas são AAAA-MM-DD. */
export function describeDueDate(dueDate: string, today: string): string {
  const verb = dueDate < today ? 'Venceu' : 'Vence';
  return `${verb} em ${formatMonthYear(monthOf(dueDate))}`;
}

/** A rentabilidade que o banco informa de um fundo: "12% em 12 meses". Negativa, é uma perda. */
export function describeTwelveMonths(percent: number): InlineTerm {
  const text = `${formatPercent(percent / FULL_PERCENT)} em 12 meses`;
  return percent < 0 ? { loss: text } : text;
}

/** O que se sabe do rendimento de uma posição, na ordem de leitura da linha; só o que existe. */
export function describeReturnTerms(item: InvestmentItem, today: string): InlineTerm[] {
  const { contractedRate, annualRatePercent, lastTwelveMonths, dueDate } = item;
  // Num prefixado, a taxa do contrato já é a taxa ao ano.
  const isFixedRate = contractedRate?.indexer === null;
  return [
    contractedRate && describeContractedRate(contractedRate),
    annualRatePercent !== null && !isFixedRate && describeAnnualRate(annualRatePercent),
    lastTwelveMonths && describeTwelveMonths(lastTwelveMonths.percent),
    dueDate && describeDueDate(dueDate, today),
  ].filter((term) => term !== null && term !== false);
}

/** Os índices que explicam as taxas, cada um com a data dele; só os que o app já guardou. */
export function describeMarketRates({ cdi, ipca }: MarketRates): string[] {
  return [
    cdi && `CDI: ${describeAnnualRate(cdi.annualPercent)} em ${formatDate(cdi.date)}`,
    ipca &&
      `IPCA: ${formatRate(ipca.twelveMonthsPercent / FULL_PERCENT)} em 12 meses, até ${formatMonthYear(ipca.month)}`,
  ].filter((term) => term !== null);
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${String(count)} ${count === 1 ? singular : pluralForm}`;
}

/** "3 posições em 2 instituições". */
export function describePositions(positionsCount: number, institutionsCount: number): string {
  return `${plural(positionsCount, 'posição', 'posições')} em ${plural(institutionsCount, 'instituição', 'instituições')}`;
}

/** Rodapé das posições resgatadas: "1 posição zerada não aparece". */
export function describeClosedPositions(closedCount: number): string {
  return closedCount === 1
    ? '1 posição zerada não aparece na lista'
    : `${String(closedCount)} posições zeradas não aparecem na lista`;
}
