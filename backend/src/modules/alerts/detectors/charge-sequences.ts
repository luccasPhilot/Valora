import { daysBetween } from '../../../shared/dates.js';
import { type ChargeRow, SUBSCRIPTIONS_SEED_KEY } from './charge-row.js';
import { descriptionWords } from './merchant-key.js';

const MIN_INTERVAL_DAYS = 25;
const MAX_INTERVAL_DAYS = 35;
/** Diferença aceita entre duas cobranças de "Assinaturas": um décimo (10%) da anterior. */
const TOLERANCE_DIVISOR = 10;

/** Duas cobranças que podem ser meses seguidos da mesma assinatura. */
interface ChargeLink {
  readonly previous: ChargeRow;
  readonly next: ChargeRow;
  readonly sharedWordsCount: number;
  readonly differenceCents: number;
}

/** A melhor sequência que termina numa cobrança. */
interface SequenceEnd {
  readonly charge: ChargeRow;
  readonly previousEnd: SequenceEnd | null;
  readonly length: number;
  readonly sharedWordsCount: number;
  readonly differenceCents: number;
}

/**
 * Separa as cobranças de um estabelecimento em sequências mensais, da cobrança mais antiga à mais
 * nova de cada uma. Os pares mais parecidos se ligam primeiro: é o que separa duas assinaturas do
 * mesmo lugar.
 */
export function mostSimilarSequences(charges: readonly ChargeRow[]): ChargeRow[][] {
  const nextOf = new Map<ChargeRow, ChargeRow>();
  const linkedAsNext = new Set<ChargeRow>();
  for (const { previous, next } of possibleLinks(charges).sort(compareLinks)) {
    if (nextOf.has(previous) || linkedAsNext.has(next)) continue;
    nextOf.set(previous, next);
    linkedAsNext.add(next);
  }
  return charges
    .filter((charge) => !linkedAsNext.has(charge))
    .map((first) => followLinks(first, nextOf));
}

/**
 * Separa as cobranças começando pela sequência mais longa possível; a semelhança só desempata. Serve
 * para o que `mostSimilarSequences` partiu: uma cobrança a mais, já com o valor ou a descrição do mês
 * seguinte, divide a assinatura em dois pedaços curtos. Sozinha, misturaria duas assinaturas do mesmo
 * lugar quando só uma delas já foi cobrada no mês.
 */
export function longestSequences(charges: readonly ChargeRow[]): ChargeRow[][] {
  const sequences: ChargeRow[][] = [];
  let remaining = [...charges].sort(compareByDate);
  while (remaining.length > 0) {
    const sequence = longestSequence(remaining);
    sequences.push(sequence);
    remaining = remaining.filter((charge) => !sequence.includes(charge));
  }
  return sequences;
}

function longestSequence(sortedCharges: readonly ChargeRow[]): ChargeRow[] {
  const ends: SequenceEnd[] = [];
  for (const charge of sortedCharges) ends.push(bestEndAt(charge, ends));
  const sequence: ChargeRow[] = [];
  for (let end = ends.toSorted(compareEnds)[0] ?? null; end; end = end.previousEnd) {
    sequence.unshift(end.charge);
  }
  return sequence;
}

function bestEndAt(charge: ChargeRow, previousEnds: readonly SequenceEnd[]): SequenceEnd {
  const candidates = previousEnds
    .filter(({ charge: previous }) => canBeConsecutive(previous, charge))
    .map((previousEnd) => ({
      charge,
      previousEnd,
      length: previousEnd.length + 1,
      sharedWordsCount: previousEnd.sharedWordsCount + countSharedWords(previousEnd.charge, charge),
      differenceCents: previousEnd.differenceCents + differenceBetween(previousEnd.charge, charge),
    }));
  const alone = { charge, previousEnd: null, length: 1, sharedWordsCount: 0, differenceCents: 0 };
  return candidates.toSorted(compareEnds)[0] ?? alone;
}

// A ordenação é estável e as cobranças chegam por data e id, então o empate total é sempre igual.
function compareEnds(left: SequenceEnd, right: SequenceEnd): number {
  return (
    right.length - left.length ||
    right.sharedWordsCount - left.sharedWordsCount ||
    left.differenceCents - right.differenceCents
  );
}

function compareByDate(left: ChargeRow, right: ChargeRow): number {
  return left.date.localeCompare(right.date) || left.id.localeCompare(right.id);
}

function followLinks(first: ChargeRow, nextOf: ReadonlyMap<ChargeRow, ChargeRow>): ChargeRow[] {
  const sequence: ChargeRow[] = [];
  for (let charge: ChargeRow | undefined = first; charge; charge = nextOf.get(charge)) {
    sequence.push(charge);
  }
  return sequence;
}

function possibleLinks(charges: readonly ChargeRow[]): ChargeLink[] {
  return charges.flatMap((previous) =>
    charges
      .filter((next) => canBeConsecutive(previous, next))
      .map((next) => ({
        previous,
        next,
        sharedWordsCount: countSharedWords(previous, next),
        differenceCents: differenceBetween(previous, next),
      })),
  );
}

// Data e id no fim deixam o resultado igual qualquer que seja a ordem das linhas.
function compareLinks(left: ChargeLink, right: ChargeLink): number {
  return (
    right.sharedWordsCount - left.sharedWordsCount ||
    left.differenceCents - right.differenceCents ||
    left.previous.date.localeCompare(right.previous.date) ||
    left.next.date.localeCompare(right.next.date) ||
    left.previous.id.localeCompare(right.previous.id) ||
    left.next.id.localeCompare(right.next.id)
  );
}

function canBeConsecutive(previous: ChargeRow, next: ChargeRow): boolean {
  return isMonthlyInterval(previous.date, next.date) && hasSameAmount(previous, next);
}

function differenceBetween(previous: ChargeRow, next: ChargeRow): number {
  return Math.abs(next.amountCents - previous.amountCents);
}

function isMonthlyInterval(from: string, to: string): boolean {
  const days = daysBetween(from, to);
  return days >= MIN_INTERVAL_DAYS && days <= MAX_INTERVAL_DAYS;
}

/** Idêntico; em "Assinaturas", com até 10% de diferença (câmbio, imposto, reajuste pequeno). */
function hasSameAmount(previous: ChargeRow, next: ChargeRow): boolean {
  const differenceCents = differenceBetween(previous, next);
  if (differenceCents === 0) return true;
  const areSubscriptions = [previous, next].every(
    (charge) => charge.categorySeedKey === SUBSCRIPTIONS_SEED_KEY,
  );
  return areSubscriptions && differenceCents * TOLERANCE_DIVISOR <= Math.abs(previous.amountCents);
}

function countSharedWords(previous: ChargeRow, next: ChargeRow): number {
  const previousWords = new Set(descriptionWords(previous.descriptionNormalized));
  const nextWords = new Set(descriptionWords(next.descriptionNormalized));
  return [...nextWords].filter((word) => previousWords.has(word)).length;
}
