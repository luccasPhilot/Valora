import { BrandAvatar } from '@/components/brand-avatar';
import type { Transaction } from '@/lib/api/transactions';
import { brandOf } from '@/lib/brands/brands';

import { CategoryBadgeIcon } from '../categories/category-icons';
import { isTransfer } from './day-groups';

const TRANSFER_ICON = 'arrow-left-right';
const UNCATEGORIZED_ICON = 'tag';

export function iconName(transaction: Transaction): string {
  if (isTransfer(transaction)) return TRANSFER_ICON;
  return transaction.category?.icon ?? UNCATEGORIZED_ICON;
}

interface TransactionIconProps {
  transaction: Transaction;
}

/**
 * O logo do estabelecimento reconhecido ou, sem ele, o ícone da categoria; transferência fica
 * sempre com as setas. O selo no canto é o banco da conta ("Dinheiro" não tem).
 */
export function TransactionIcon({ transaction }: TransactionIconProps) {
  const merchant = isTransfer(transaction) ? null : brandOf(transaction.merchantBrandId);
  const bank = brandOf(transaction.account.brandId);
  return (
    <span className="relative shrink-0">
      {merchant ? (
        <BrandAvatar brand={merchant} />
      ) : (
        <CategoryBadgeIcon name={iconName(transaction)} />
      )}
      {bank ? (
        <span className="absolute -right-0.5 -bottom-0.5">
          <BrandAvatar brand={bank} size="badge" />
        </span>
      ) : null}
    </span>
  );
}
