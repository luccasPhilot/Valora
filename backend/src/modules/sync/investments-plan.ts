import type { SyncedInvestment } from './sync.types.js';

/** Posição do banco já gravada: só o que a regra compara. */
export interface StoredPosition {
  readonly id: string;
  readonly pluggyInvestmentId: string;
  readonly name: string;
  readonly type: string;
  readonly subtype: string | null;
  readonly purchaseDate: string | null;
  readonly dueDate: string | null;
  readonly balanceCents: number;
  /** Dia do valor mantido, AAAA-MM-DD; nulo = não mantido. */
  readonly heldFrom: string | null;
}

export interface InvestmentsPlanInput {
  readonly stored: readonly StoredPosition[];
  readonly returned: readonly SyncedInvestment[];
  /** Numa coleta incompleta, não vir na resposta não diz nada sobre a posição. */
  readonly isCollectionComplete: boolean;
}

export interface InvestmentsPlan {
  /** O que grava como veio, com a foto do dia. */
  readonly toSave: readonly SyncedInvestment[];
  /** Posições que passam a mantidas agora: valor antigo, sem foto do dia. */
  readonly toHoldIds: readonly string[];
  /** Posições que não vieram e vão a zero, com a foto do dia. */
  readonly toZeroIds: readonly string[];
}

type TitleIdentity = Pick<StoredPosition, 'type' | 'subtype' | 'name' | 'purchaseDate' | 'dueDate'>;

// O saldo fica de fora: muda todo dia.
function titleKeyOf({ type, subtype, name, purchaseDate, dueDate }: TitleIdentity): string {
  return JSON.stringify([type, subtype, name, purchaseDate, dueDate]);
}

function countByTitle(positions: readonly TitleIdentity[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const position of positions) {
    const key = titleKeyOf(position);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * As mantidas que o banco mandou de novo com outro id. Com quantidades diferentes não dá para saber
 * qual é qual: nenhuma é trocada, e o aviso da tela continua.
 */
function findReplaced(
  held: readonly StoredPosition[],
  { stored, returned }: InvestmentsPlanInput,
): StoredPosition[] {
  const storedIds = new Set(stored.map(({ pluggyInvestmentId }) => pluggyInvestmentId));
  const isNewWithBalance = ({ pluggyInvestmentId, balanceCents }: SyncedInvestment) =>
    balanceCents !== 0 && !storedIds.has(pluggyInvestmentId);
  const newCounts = countByTitle(returned.filter(isNewWithBalance));
  const heldCounts = countByTitle(held);
  return held.filter((position) => {
    const key = titleKeyOf(position);
    return newCounts.get(key) === heldCounts.get(key);
  });
}

/**
 * Decide, por posição, o que gravar, manter e zerar. Se nenhuma posição que tinha saldo voltou, quase
 * nunca foi resgate: a conexão caiu, e os valores são mantidos. Uma posição nova não conta como volta.
 */
export function planInvestments(input: InvestmentsPlanInput): InvestmentsPlan {
  const returnedById = new Map(input.returned.map((row) => [row.pluggyInvestmentId, row]));
  const isAbsent = (position: StoredPosition) => !returnedById.has(position.pluggyInvestmentId);
  const cameBack = (position: StoredPosition) =>
    (returnedById.get(position.pluggyInvestmentId)?.balanceCents ?? 0) !== 0;
  const hasVanished = (position: StoredPosition) =>
    isAbsent(position) ? input.isCollectionComplete : !cameBack(position);

  const funded = input.stored.filter(({ balanceCents }) => balanceCents !== 0);
  const free = funded.filter(({ heldFrom }) => heldFrom === null);
  const vanished = free.filter(hasVanished);
  const isRedemption = free.some(cameBack);
  const newlyHeld = isRedemption ? [] : vanished;
  const stillHeld = funded.filter((row) => row.heldFrom !== null && !cameBack(row));
  const replaced = new Set(findReplaced([...stillHeld, ...newlyHeld], input));

  const kept = [...stillHeld, ...newlyHeld].filter((position) => !replaced.has(position));
  const keptPluggyIds = new Set(kept.map(({ pluggyInvestmentId }) => pluggyInvestmentId));
  const toZero = [...(isRedemption ? vanished : []), ...replaced].filter(isAbsent);
  return {
    toSave: input.returned.filter((row) => !keptPluggyIds.has(row.pluggyInvestmentId)),
    toHoldIds: newlyHeld.filter((position) => !replaced.has(position)).map(({ id }) => id),
    toZeroIds: toZero.map(({ id }) => id),
  };
}
