import { Money } from '@/components/money';
import type { InstallmentPurchase } from '@/lib/api/installment-purchases';
import { formatDate, formatMonth } from '@/lib/format';

import { PurchaseIcon } from './purchase-icon';
import { cardLabel, paidPercentOf } from './purchase-labels';

interface PurchaseRowProps {
  purchase: InstallmentPurchase;
  onOpen: (purchase: InstallmentPurchase) => void;
}

function PurchaseIdentity({ purchase }: { purchase: InstallmentPurchase }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PurchaseIcon purchase={purchase} />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="line-clamp-2 min-w-0 text-sm font-medium break-words">
            {purchase.description}
          </span>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium whitespace-nowrap text-secondary-foreground">
            <span className="sr-only">Parcela </span>
            {purchase.currentNumber} de {purchase.installmentTotal}
          </span>
        </span>
        <span className="block text-xs text-muted-foreground">
          {cardLabel(purchase.card)} · comprada em {formatDate(purchase.purchaseDate)}
        </span>
      </span>
    </span>
  );
}

function PurchaseProgress({ purchase }: { purchase: InstallmentPurchase }) {
  return (
    <span className="block space-y-1.5">
      <span className="sr-only">
        Parcelas pagas: {purchase.paidCount} de {purchase.installmentTotal}
      </span>
      <span className="block h-2 overflow-hidden rounded-full bg-track" aria-hidden="true">
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${String(paidPercentOf(purchase))}%` }}
        />
      </span>
      <span className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
        <span className="tabular-nums">
          Pago <Money cents={purchase.paidCents} /> · Falta{' '}
          <Money cents={purchase.remainingCents} />
        </span>
        <span>Última parcela na fatura de {formatMonth(purchase.lastMonth)}</span>
      </span>
    </span>
  );
}

/** Uma compra parcelada: quanto é a parcela, quanto já foi pago e quando acaba. Abre o detalhe. */
export function PurchaseRow({ purchase, onOpen }: PurchaseRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(purchase)}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem] lg:gap-x-8"
      >
        <PurchaseIdentity purchase={purchase} />
        <span className="text-right text-sm font-semibold whitespace-nowrap tabular-nums lg:order-last">
          <Money cents={purchase.installmentCents} />
        </span>
        <span className="col-span-2 lg:col-span-1">
          <PurchaseProgress purchase={purchase} />
        </span>
      </button>
    </li>
  );
}
