import { daysBetween } from '../../../shared/dates.js';
import type { AlertSituation } from '../alert-situations.js';
import {
  type ChargeRow,
  groupByKey,
  isPluggyTransfer,
  isRelevantCharge,
  messageDescription,
  SUBSCRIPTIONS_SEED_KEY,
} from './charge-row.js';
import { longestSequences, mostSimilarSequences } from './charge-sequences.js';
import { merchantKey } from './merchant-key.js';

const MIN_SEQUENCE_LENGTH = 3;
const MAX_DAYS_SINCE_LAST_CHARGE = 45;
// Combustível de valor redondo se repete todo mês e não é assinatura.
const TRANSPORT_SEED_KEY = 'transport';

export function subscriptionDedupeKey(descriptionNormalized: string): string {
  return `subscription_detected:${merchantKey(descriptionNormalized)}`;
}

/** Uma assinatura ativa: uma sequência mensal do mesmo estabelecimento que ainda está em dia. */
export interface ActiveSubscription {
  readonly latestCharge: ChargeRow;
  /** Valor da cobrança mais recente, positivo. */
  readonly amountCents: number;
  readonly chargesCount: number;
}

/**
 * Assinatura: 3 ou mais cobranças do mesmo estabelecimento (em qualquer conta) em sequência mensal,
 * com a última de até 45 dias (`today` é AAAA-MM-DD). Um estabelecimento pode ter mais de uma. É a
 * única definição de assinatura: o alerta e a análise de categorias leem daqui.
 */
export function findActiveSubscriptions(
  rows: readonly ChargeRow[],
  today: string,
): ActiveSubscription[] {
  const groups = groupByKey(rows.filter(isSubscriptionCharge), (row) =>
    merchantKey(row.descriptionNormalized),
  );
  return groups
    .flatMap((charges) => activeSubscriptionsOf(charges, today))
    .sort((left, right) => compareByRecency(left.latestCharge, right.latestCharge));
}

/**
 * Primeiro as sequências de cobranças parecidas; depois, com o que não formou assinatura, as mais
 * longas, para uma cobrança a mais não fazer a assinatura sumir.
 */
function activeSubscriptionsOf(charges: readonly ChargeRow[], today: string): ActiveSubscription[] {
  const similar = mostSimilarSequences(charges).filter((sequence) => isActive(sequence, today));
  const alreadyUsed = new Set(similar.flat());
  const leftovers = charges.filter((charge) => !alreadyUsed.has(charge));
  const recovered = longestSequences(leftovers).filter((sequence) => isActive(sequence, today));
  return [...similar, ...recovered].flatMap((sequence) => {
    const latestCharge = sequence.at(-1);
    if (!latestCharge) return [];
    return [
      { latestCharge, amountCents: -latestCharge.amountCents, chargesCount: sequence.length },
    ];
  });
}

/** Uma situação por estabelecimento, ligada à cobrança mais recente dele. */
export function detectSubscriptions(rows: readonly ChargeRow[], today: string): AlertSituation[] {
  const situations = new Map<string, AlertSituation>();
  for (const { latestCharge } of findActiveSubscriptions(rows, today)) {
    const situation = subscriptionSituation(latestCharge);
    if (!situations.has(situation.dedupeKey)) situations.set(situation.dedupeKey, situation);
  }
  return [...situations.values()];
}

/** Assinatura em "Assinaturas" vale mesmo que o Pluggy a chame de transferência (cobrança no exterior). */
function isSubscriptionCharge(row: ChargeRow): boolean {
  if (!isRelevantCharge(row) || row.categorySeedKey === TRANSPORT_SEED_KEY) return false;
  return row.categorySeedKey === SUBSCRIPTIONS_SEED_KEY || !isPluggyTransfer(row);
}

function isActive(sequence: readonly ChargeRow[], today: string): boolean {
  const latestCharge = sequence.at(-1);
  if (!latestCharge || sequence.length < MIN_SEQUENCE_LENGTH) return false;
  return daysBetween(latestCharge.date, today) <= MAX_DAYS_SINCE_LAST_CHARGE;
}

function compareByRecency(left: ChargeRow, right: ChargeRow): number {
  return right.date.localeCompare(left.date) || left.id.localeCompare(right.id);
}

function subscriptionSituation(latestCharge: ChargeRow): AlertSituation {
  return {
    type: 'subscription_detected',
    dedupeKey: subscriptionDedupeKey(latestCharge.descriptionNormalized),
    message: `Assinatura detectada: ${messageDescription(latestCharge.description)}`,
    categoryId: null,
    connectionId: null,
    transactionId: latestCharge.id,
  };
}
