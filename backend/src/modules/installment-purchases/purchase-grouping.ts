/** Parcela recebida do banco: saída de um cartão, com `installmentTotal` maior que 1. */
export interface InstallmentTransaction {
  readonly id: string;
  readonly accountId: string;
  readonly date: string;
  /** Dia da compra, igual em todas as parcelas dela. Nulo quando o banco não informa. */
  readonly purchaseDate: string | null;
  readonly descriptionNormalized: string;
  /** Negativo: compra. Estornos (positivos) não formam compra. */
  readonly amountCents: number;
  readonly isPending: boolean;
  readonly installmentNumber: number;
  readonly installmentTotal: number;
}

export interface InstallmentPurchase<T extends InstallmentTransaction = InstallmentTransaction> {
  /** A menor parcela recebida: o id dela é o id da compra. */
  readonly first: T;
  /** A maior parcela recebida, de onde saem as previstas. */
  readonly latest: T;
  /** Uma por número, em ordem de número. */
  readonly received: readonly T[];
  /** Ids de todas as transações da compra, inclusive as repetidas de um mesmo número. */
  readonly transactionIds: readonly string[];
}

function isInstallment({
  amountCents,
  installmentNumber,
  installmentTotal,
}: InstallmentTransaction) {
  return (
    amountCents < 0 &&
    installmentTotal > 1 &&
    installmentNumber >= 1 &&
    installmentNumber <= installmentTotal
  );
}

// O valor fica fora da chave: as parcelas de uma mesma compra variam em centavos (60,00 e 59,98).
function keyWithoutDate(transaction: InstallmentTransaction): string {
  const { accountId, descriptionNormalized, installmentTotal } = transaction;
  return JSON.stringify([accountId, descriptionNormalized, installmentTotal]);
}

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string | null): Map<string | null, T[]> {
  const groups = new Map<string | null, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/** A última compra feita até a data da parcela; se todas forem depois dela, a mais antiga. */
function closestPurchaseDate(purchaseDates: readonly string[], date: string): string | null {
  const earlierDates = purchaseDates.filter((purchaseDate) => purchaseDate <= date);
  return earlierDates.at(-1) ?? purchaseDates[0] ?? null;
}

/** Separa pela data da compra. Parcela sem a data entra numa das compras iguais que têm. */
function splitByPurchaseDate<T extends InstallmentTransaction>(transactions: readonly T[]): T[][] {
  const purchaseDates = transactions
    .flatMap(({ purchaseDate }) => (purchaseDate === null ? [] : [purchaseDate]))
    .sort();
  const groups = groupBy(
    transactions,
    ({ purchaseDate, date }) => purchaseDate ?? closestPurchaseDate(purchaseDates, date),
  );
  return [...groups.values()];
}

/** Entre duas do mesmo número, vale a postada; no mesmo status, a mais recente. */
function shouldReplace(candidate: InstallmentTransaction, current: InstallmentTransaction) {
  if (candidate.isPending !== current.isPending) return current.isPending;
  return candidate.date > current.date;
}

function toPurchase<T extends InstallmentTransaction>(
  transactions: readonly T[],
): InstallmentPurchase<T>[] {
  const byNumber = new Map<number, T>();
  for (const transaction of transactions) {
    const current = byNumber.get(transaction.installmentNumber);
    if (!current || shouldReplace(transaction, current)) {
      byNumber.set(transaction.installmentNumber, transaction);
    }
  }
  const received = [...byNumber.values()].sort(
    (left, right) => left.installmentNumber - right.installmentNumber,
  );
  const first = received[0];
  const latest = received.at(-1);
  if (!first || !latest) return [];
  return [{ first, latest, received, transactionIds: transactions.map(({ id }) => id) }];
}

/**
 * Junta as parcelas em compras: mesmo cartão, data da compra, descrição normalizada e total de
 * parcelas. O Pluggy não manda um id da compra.
 */
export function groupIntoPurchases<T extends InstallmentTransaction>(
  transactions: readonly T[],
): InstallmentPurchase<T>[] {
  const similarPurchases = groupBy(transactions.filter(isInstallment), keyWithoutDate);
  return [...similarPurchases.values()].flatMap(splitByPurchaseDate).flatMap(toPurchase);
}
