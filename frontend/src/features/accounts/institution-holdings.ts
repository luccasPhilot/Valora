import type { Account } from '@/lib/api/accounts';

export type HoldingKind = 'accounts' | 'cards' | 'investments';

export interface Holding {
  readonly kind: HoldingKind;
  readonly count: number;
  /** O texto inteiro, para leitor de tela: o ícone sozinho não diz o que o número conta. */
  readonly label: string;
}

const LABELS: Readonly<Record<HoldingKind, readonly [singular: string, plural: string]>> = {
  accounts: ['conta', 'contas'],
  cards: ['cartão', 'cartões'],
  investments: ['investimento', 'investimentos'],
};

function holding(kind: HoldingKind, count: number): Holding {
  const [singular, plural] = LABELS[kind];
  return { kind, count, label: `${count} ${count === 1 ? singular : plural}` };
}

/** O que o banco tem, como no cabeçalho do Pluggy Passport. Tipo com zero não aparece. */
export function holdingsOf(accounts: readonly Account[], investmentsCount: number): Holding[] {
  const cardsCount = accounts.filter((account) => account.type === 'credit_card').length;
  const accountsCount = accounts.filter(
    (account) => account.type === 'checking' || account.type === 'savings',
  ).length;
  return [
    holding('accounts', accountsCount),
    holding('cards', cardsCount),
    holding('investments', investmentsCount),
  ].filter(({ count }) => count > 0);
}
