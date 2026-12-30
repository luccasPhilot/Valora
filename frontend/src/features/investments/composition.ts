import type { InvestmentGroup } from '@/lib/api/investments';

import { investmentTypeInfo } from './investment-labels';

const FULL_PERCENT = 100;
// As variáveis cruas (`--chart-N`) sempre existem; as `--color-chart-N` do Tailwind só são emitidas quando alguma classe as usa.
const OTHER_COLOR = 'var(--chart-other)';
/** Uma fatia menor que isto, em percentual da volta, sumiria no espaço entre as vizinhas. */
const MIN_ARC_LENGTH = 1.5;
/** Espaço entre as fatias, em percentual da volta: de 2 a 3 px no tamanho em que o gráfico aparece. */
const ARC_GAP = 0.5;

/**
 * Os slots da paleta de gráficos para cada número de fatias. Num círculo a última encosta na primeira:
 * com os slots em sequência, 3, 5 e 7 fatias deixariam lado a lado duas cores que o daltonismo
 * confunde. O teste dos tokens refaz a conta com as cores do CSS.
 */
const SLOTS_BY_COUNT: readonly (readonly number[])[] = [
  [1],
  [1, 2],
  [1, 2, 4],
  [1, 2, 3, 4],
  [1, 2, 4, 5, 6],
  [1, 2, 3, 4, 5, 6],
  [1, 2, 3, 4, 5, 8, 6],
  [1, 2, 3, 4, 5, 8, 7, 6],
];

/** Uma parte do total investido: um tipo ou uma instituição. */
export interface CompositionSlice {
  /** O tipo do Pluggy ou o nome da instituição. */
  readonly id: string;
  readonly label: string;
  readonly totalCents: number;
  /** De 0 a 100. */
  readonly percent: number;
  readonly color: string;
}

export interface RingArc extends CompositionSlice {
  /** Onde a fatia começa e quanto ela ocupa, em percentual da volta. */
  readonly start: number;
  readonly length: number;
}

/** O traço de um arco do anel. Sem fatia (`id` nulo), ele fica fechado no fim da volta. */
export interface RingStroke {
  readonly id: string | null;
  readonly color: string;
  readonly start: number;
  readonly length: number;
}

interface RingState {
  /** Quantos arcos o anel mantém, mesmo que este gráfico tenha menos fatias. */
  readonly arcCount: number;
  /** Fechado, todos os arcos ficam no começo da volta, sem tamanho: é de onde eles se abrem. */
  readonly isOpen: boolean;
}

function sum(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0);
}

/** A cor de cada fatia, na ordem delas. Da nona em diante vale o cinza de "Outros". */
export function ringColors(count: number): string[] {
  const slots = SLOTS_BY_COUNT[Math.min(count, SLOTS_BY_COUNT.length) - 1] ?? [];
  return Array.from({ length: count }, (_, index) =>
    index < slots.length ? `var(--chart-${String(slots[index])})` : OTHER_COLOR,
  );
}

function withColors(shares: readonly Omit<CompositionSlice, 'color'>[]): CompositionSlice[] {
  const held = shares.filter(({ totalCents }) => totalCents > 0);
  const colors = ringColors(held.length);
  return held.map((share, index) => ({ ...share, color: colors[index] ?? OTHER_COLOR }));
}

/** A parte de cada tipo, na ordem da API (do maior para o menor). */
export function slicesByType(groups: readonly InvestmentGroup[]): CompositionSlice[] {
  return withColors(
    groups.map(({ type, totalCents, percent }) => ({
      id: type,
      label: investmentTypeInfo(type).label,
      totalCents,
      percent,
    })),
  );
}

/** A parte de cada instituição, somando as posições de todos os tipos, da maior para a menor. */
export function slicesByInstitution(groups: readonly InvestmentGroup[]): CompositionSlice[] {
  const totals = new Map<string, number>();
  for (const { institutionName, balanceCents } of groups.flatMap(({ items }) => items)) {
    totals.set(institutionName, (totals.get(institutionName) ?? 0) + balanceCents);
  }
  const portfolioCents = sum([...totals.values()]);
  const shares = [...totals].map(([name, totalCents]) => ({
    id: name,
    label: name,
    totalCents,
    percent: (totalCents / portfolioCents) * FULL_PERCENT,
  }));
  return withColors(
    shares.sort(
      (first, second) =>
        second.totalCents - first.totalCents || first.label.localeCompare(second.label),
    ),
  );
}

/** A cor da fatia de um tipo; quem não tem fatia fica em cinza. */
export function colorOfType(slices: readonly CompositionSlice[], type: string): string {
  return slices.find(({ id }) => id === type)?.color ?? OTHER_COLOR;
}

/** O desenho de cada fatia. A muito pequena ganha o mínimo visível, e as outras cedem o espaço. */
export function ringArcs(slices: readonly CompositionSlice[]): RingArc[] {
  const totalCents = sum(slices.map((slice) => slice.totalCents));
  const lengths = slices.map((slice) =>
    Math.max((slice.totalCents / totalCents) * FULL_PERCENT, MIN_ARC_LENGTH),
  );
  const scale = FULL_PERCENT / sum(lengths);
  return slices.map((slice, index) => ({
    ...slice,
    start: sum(lengths.slice(0, index)) * scale,
    length: (lengths[index] ?? 0) * scale,
  }));
}

/**
 * Os traços do anel, sempre na mesma quantidade: assim o CSS anima cada arco do lugar antigo para o
 * novo, e a fatia que sobra na troca encolhe no fim da volta em vez de sumir de repente.
 */
export function ringStrokes(
  slices: readonly CompositionSlice[],
  { arcCount, isOpen }: RingState,
): RingStroke[] {
  const arcs = ringArcs(slices);
  const gap = slices.length > 1 ? ARC_GAP : 0;
  return Array.from({ length: arcCount }, (_, index) => {
    const arc = arcs[index];
    if (!arc) return { id: null, color: 'transparent', start: FULL_PERCENT, length: 0 };
    if (!isOpen) return { id: arc.id, color: arc.color, start: 0, length: 0 };
    return { id: arc.id, color: arc.color, start: arc.start + gap / 2, length: arc.length - gap };
  });
}
