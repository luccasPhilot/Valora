import { CheckCheck, Copy, PencilLine, Tag } from 'lucide-react';

import type { Transaction } from '@/lib/api/transactions';

const BADGE_BASE_CLASSES =
  'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap';

/** "Manual" em `secondary`, com ícone: a transação foi lançada por você, não veio do banco. */
export function ManualBadge() {
  return (
    <span className={`${BADGE_BASE_CLASSES} bg-secondary text-secondary-foreground`}>
      <PencilLine className="size-3" aria-hidden="true" />
      Manual
    </span>
  );
}

/** Texto `warning` sobre `warning-surface`: pede conferência, sem o peso do vermelho. */
export function PossibleDuplicateBadge() {
  return (
    <span className={`${BADGE_BASE_CLASSES} bg-warning-surface text-warning`}>
      <Copy className="size-3" aria-hidden="true" />
      Possível duplicata
    </span>
  );
}

/** Na caixa "Para revisar": a transação ainda não tem categoria. Neutro, sem cor de alerta. */
export function UncategorizedBadge() {
  return (
    <span className={`${BADGE_BASE_CLASSES} bg-muted text-foreground`}>
      <Tag className="size-3" aria-hidden="true" />
      Sem categoria
    </span>
  );
}

export const AUTO_REVIEWED_LABEL = 'Revisada automaticamente';

/** Só o ícone, neutro: metade da lista pode ter a marca. O texto por extenso fica no detalhe. */
export function AutoReviewedMark() {
  return (
    <span
      title={AUTO_REVIEWED_LABEL}
      className="inline-flex shrink-0 items-center text-muted-foreground"
    >
      <CheckCheck className="size-4" aria-hidden="true" />
      <span className="sr-only">{AUTO_REVIEWED_LABEL}</span>
    </span>
  );
}

export function hasOriginBadges(transaction: Transaction): boolean {
  return transaction.source === 'manual' || transaction.possibleDuplicateOfId !== null;
}

/** Os badges de origem da transação: "Manual" e, no banco, "Possível duplicata". */
export function OriginBadges({ transaction }: { transaction: Transaction }) {
  return (
    <>
      {transaction.source === 'manual' ? <ManualBadge /> : null}
      {transaction.possibleDuplicateOfId !== null ? <PossibleDuplicateBadge /> : null}
    </>
  );
}
