import type { InstallmentPurchase } from '@/lib/api/installment-purchases';

import { EntryIcon } from '../transactions/transaction-icon';

const UNCATEGORIZED_ICON = 'tag';

/** O mesmo ícone da transação: a loja ou a categoria, com o selo do banco do cartão. */
export function PurchaseIcon({ purchase }: { purchase: InstallmentPurchase }) {
  return (
    <EntryIcon
      merchantBrandId={purchase.merchantBrandId}
      bankBrandId={purchase.card.brandId}
      fallbackIconName={purchase.category?.icon ?? UNCATEGORIZED_ICON}
    />
  );
}
