import type { AccountRecord } from './accounts.repository.js';

export interface AccountTotals {
  /** Corrente + poupança não ocultas. Cartões e "Dinheiro" ficam de fora. */
  readonly totalBalanceCents: number;
  /** Limite usado dos cartões não ocultos: a dívida inteira, com as parcelas que ainda vão cair. */
  readonly creditCardDebtCents: number;
  /** Limites disponíveis dos cartões não ocultos. */
  readonly availableCreditCents: number;
}

type AccountForTotals = Pick<
  AccountRecord,
  'type' | 'isHidden' | 'balanceCents' | 'availableLimitCents'
>;

interface CardForOpenBills {
  readonly isHidden: boolean;
  readonly currentBillCents: number | null;
}

const BALANCE_ACCOUNT_TYPES: readonly AccountRecord['type'][] = ['checking', 'savings'];

/** Conta que entra no saldo total: corrente ou poupança, não oculta. */
export function isIncludedInTotalBalance(
  account: Pick<AccountRecord, 'type' | 'isHidden'>,
): boolean {
  return !account.isHidden && BALANCE_ACCOUNT_TYPES.includes(account.type);
}

function sumCents(values: readonly (number | null)[]): number {
  return values.reduce<number>((sum, cents) => sum + (cents ?? 0), 0);
}

/** "Faturas em aberto": o que falta pagar das faturas atuais dos cartões não ocultos. */
export function sumOpenBills(accounts: readonly CardForOpenBills[]): number {
  return sumCents(
    accounts.filter(({ isHidden }) => !isHidden).map(({ currentBillCents }) => currentBillCents),
  );
}

// Única definição de saldo total do app: o Início usa esta mesma função.
export function calculateAccountTotals(accounts: readonly AccountForTotals[]): AccountTotals {
  const visibleAccounts = accounts.filter((account) => !account.isHidden);
  const creditCards = visibleAccounts.filter((account) => account.type === 'credit_card');
  const balanceAccounts = visibleAccounts.filter(isIncludedInTotalBalance);
  return {
    totalBalanceCents: sumCents(balanceAccounts.map((account) => account.balanceCents)),
    creditCardDebtCents: sumCents(creditCards.map((account) => account.balanceCents)),
    availableCreditCents: sumCents(creditCards.map((account) => account.availableLimitCents)),
  };
}
