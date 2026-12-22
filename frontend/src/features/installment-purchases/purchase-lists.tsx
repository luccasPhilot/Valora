import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { InstallmentPurchase } from '@/lib/api/installment-purchases';

import type { useInstallmentPurchases } from './installment-purchases-queries';
import { PurchaseRow } from './purchase-row';

/** Quantas compras aparecem antes de "Mostrar mais" (Design System, "Hierarquia dos cartões"). */
const COLLAPSED_ROW_COUNT = 5;

const CARD_CLASSES = 'overflow-hidden rounded-xl border bg-card shadow-card';

interface PurchaseListProps {
  list: ReturnType<typeof useInstallmentPurchases>;
  onOpen: (purchase: InstallmentPurchase) => void;
}

function purchasesOf(list: PurchaseListProps['list']): InstallmentPurchase[] {
  return list.data?.pages.flatMap((page) => page.items) ?? [];
}

export function totalOf(list: PurchaseListProps['list']): number {
  return list.data?.pages[0]?.pagination.total ?? 0;
}

function LoadMore({ list }: Pick<PurchaseListProps, 'list'>) {
  if (!list.hasNextPage) return null;
  return (
    <div className="border-t p-2">
      {list.isFetchNextPageError ? (
        <p role="alert" className="px-2 py-1 text-center text-sm text-muted-foreground">
          Não foi possível carregar mais compras. Tente de novo.
        </p>
      ) : null}
      <Button
        variant="ghost"
        className="w-full"
        disabled={list.isFetchingNextPage}
        onClick={() => void list.fetchNextPage()}
      >
        {list.isFetchingNextPage ? 'Carregando…' : 'Carregar mais'}
      </Button>
    </div>
  );
}

/** As compras em andamento: as 5 primeiras e "Mostrar mais N". */
export function ActivePurchases({ list, onOpen }: PurchaseListProps) {
  const listId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const purchases = purchasesOf(list);
  const hiddenCount = totalOf(list) - COLLAPSED_ROW_COUNT;
  const visiblePurchases = isExpanded ? purchases : purchases.slice(0, COLLAPSED_ROW_COUNT);
  return (
    <div className={CARD_CLASSES}>
      <ul id={listId} aria-label="Compras em andamento" className="divide-y divide-border">
        {visiblePurchases.map((purchase) => (
          <PurchaseRow key={purchase.id} purchase={purchase} onOpen={onOpen} />
        ))}
      </ul>
      {isExpanded ? <LoadMore list={list} /> : null}
      {hiddenCount > 0 ? (
        <div className="border-t p-2">
          <Button
            variant="ghost"
            className="w-full"
            aria-expanded={isExpanded}
            aria-controls={listId}
            onClick={() => setIsExpanded((wasExpanded) => !wasExpanded)}
          >
            {isExpanded ? 'Mostrar menos' : `Mostrar mais ${String(hiddenCount)}`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** As compras já pagas, recolhidas: ficam para consulta e não competem com as em andamento. */
export function FinishedPurchases({ list, onOpen }: PurchaseListProps) {
  const contentId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const total = totalOf(list);
  if (total === 0) return null;
  return (
    <section aria-label="Quitadas" className={CARD_CLASSES}>
      <h2 className="font-display text-base font-semibold">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={() => setIsOpen((wasOpen) => !wasOpen)}
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        >
          <span>Quitadas ({total})</span>
          <ChevronDown
            className={`size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div id={contentId} hidden={!isOpen}>
        <ul className="divide-y divide-border border-t">
          {purchasesOf(list).map((purchase) => (
            <PurchaseRow key={purchase.id} purchase={purchase} onOpen={onOpen} />
          ))}
        </ul>
        <LoadMore list={list} />
      </div>
    </section>
  );
}
