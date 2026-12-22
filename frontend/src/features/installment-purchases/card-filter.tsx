import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import type { Account } from '@/lib/api/accounts';

import { cardLabel } from './purchase-labels';

const CARD_FIELD_ID = 'installments-card';
const ALL_CARDS = '';

interface CardFilterProps {
  cards: readonly Account[];
  cardId: string | null;
  onChange: (cardId: string | null) => void;
}

export function CardFilter({ cards, cardId, onChange }: CardFilterProps) {
  return (
    <div className="flex w-full items-center gap-3 sm:w-auto">
      <Label htmlFor={CARD_FIELD_ID}>Cartão</Label>
      <div className="min-w-0 flex-1 sm:w-64">
        <Select
          id={CARD_FIELD_ID}
          value={cardId ?? ALL_CARDS}
          onChange={(event) => onChange(event.target.value || null)}
        >
          <option value={ALL_CARDS}>Todos</option>
          {cards.map((card) => (
            <option key={card.id} value={card.id}>
              {cardLabel(card)}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
