import { useSearchParams } from 'react-router';

import type { Account } from '@/lib/api/accounts';

import { useAccountsOverview } from '../accounts/accounts-queries';

const CARD_PARAM = 'cartao';
const NO_CARDS: readonly Account[] = [];

/** Os cartões que somam nos totais e o escolhido, guardado no endereço (`?cartao=<id>`). */
export function useCardFilter() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: accounts } = useAccountsOverview();
  const cards =
    accounts?.items.filter((account) => account.type === 'credit_card' && !account.isHidden) ??
    NO_CARDS;
  const requestedId = searchParams.get(CARD_PARAM);
  // Endereço de um cartão que saiu do Valora: vale "Todos", em vez de um erro sem saída.
  const isUnknownCard = accounts !== undefined && !cards.some((card) => card.id === requestedId);
  const cardId = isUnknownCard ? null : requestedId;

  function chooseCard(nextId: string | null) {
    setSearchParams(nextId ? { [CARD_PARAM]: nextId } : {}, { replace: true });
  }

  return { cards, cardId, chooseCard };
}
