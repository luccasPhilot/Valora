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

interface EntryIconProps {
  merchantBrandId: string | null;
  bankBrandId: string | null;
  /** O ícone da bolinha quando o estabelecimento não é reconhecido. */
  fallbackIconName: string;
}

/** O logo do estabelecimento ou o ícone da categoria, com o selo do banco no canto. */
export function EntryIcon({ merchantBrandId, bankBrandId, fallbackIconName }: EntryIconProps) {
  const merchant = brandOf(merchantBrandId);
  const bank = brandOf(bankBrandId);
  return (
    <span className="relative shrink-0">
      {merchant ? <BrandAvatar brand={merchant} /> : <CategoryBadgeIcon name={fallbackIconName} />}
      {bank ? (
        <span className="absolute -right-0.5 -bottom-0.5">
          <BrandAvatar brand={bank} size="badge" />
        </span>
      ) : null}
    </span>
  );
}

interface TransactionIconProps {
  transaction: Transaction;
}

/**
 * O logo do estabelecimento reconhecido ou, sem ele, o ícone da categoria; transferência fica
 * sempre com as setas. O selo no canto é o banco da conta ("Dinheiro" não tem).
 */
export function TransactionIcon({ transaction }: TransactionIconProps) {
  return (
    <EntryIcon
      merchantBrandId={isTransfer(transaction) ? null : transaction.merchantBrandId}
      bankBrandId={transaction.account.brandId}
      fallbackIconName={iconName(transaction)}
    />
  );
}
