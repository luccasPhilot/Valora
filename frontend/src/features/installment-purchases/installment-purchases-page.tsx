import { Layers } from 'lucide-react';
import { useState } from 'react';

import { NoticeRegion } from '@/components/notice-region';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { RowsSkeleton } from '@/components/states/skeletons';
import { Skeleton } from '@/components/ui/skeleton';
import { useNotice } from '@/hooks/use-notice';
import type { Category } from '@/lib/api/categories';

import { useCategories } from '../categories/categories-queries';
import { RuleSuggestionPrompt } from '../categories/rule-suggestion-prompt';
import { useRuleSuggestionOffer } from '../categories/use-rule-suggestion-offer';
import { TransactionDetailHost } from '../transactions/transaction-detail-host';
import { usePickCategory } from '../transactions/use-pick-category';
import { CardFilter } from './card-filter';
import { CommitmentOverview } from './commitment-overview';
import { useInstallmentPurchases, useInstallmentSummary } from './installment-purchases-queries';
import { ActivePurchases, FinishedPurchases, totalOf } from './purchase-lists';
import { useCardFilter } from './use-card-filter';

const SKELETON_ROWS = 3;
const NO_CATEGORIES: readonly Category[] = [];

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-4">
      <Skeleton className="h-36 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    </div>
  );
}

function usePurchasesScreen(accountId: string | null) {
  const summary = useInstallmentSummary(accountId);
  const active = useInstallmentPurchases({ status: 'active', accountId });
  const finished = useInstallmentPurchases({ status: 'finished', accountId });
  const queries = [summary, active, finished];
  return {
    summary,
    active,
    finished,
    isPending: queries.some((query) => query.isPending),
    // Uma atualização que falha não derruba o que já está na tela.
    isError: queries.some((query) => query.isError && !query.data),
    retry: () => queries.forEach((query) => void query.refetch()),
  };
}

type PurchasesScreen = ReturnType<typeof usePurchasesScreen>;

function PurchasesContent({
  screen,
  cardId,
  onOpen,
}: {
  screen: PurchasesScreen;
  cardId: string | null;
  onOpen: (purchaseId: string) => void;
}) {
  if (screen.isError) return <ErrorState onRetry={screen.retry} />;
  if (screen.isPending) return <RowsSkeleton rowCount={SKELETON_ROWS} />;
  return (
    <>
      {totalOf(screen.active) === 0 ? (
        <EmptyState
          icon={Layers}
          title="Nenhuma compra parcelada em andamento"
          description={
            cardId
              ? 'Este cartão não tem parcelas a pagar. Escolha “Todos” para ver os outros.'
              : 'Quando uma compra parcelada chegar do banco, ela aparece aqui com o que falta pagar.'
          }
        />
      ) : (
        <ActivePurchases list={screen.active} onOpen={(purchase) => onOpen(purchase.id)} />
      )}
      <FinishedPurchases list={screen.finished} onOpen={(purchase) => onOpen(purchase.id)} />
    </>
  );
}

/** Todas as compras parceladas: o que falta pagar, em quais faturas cai e quando cada uma acaba. */
export function Component() {
  const { cards, cardId, chooseCard } = useCardFilter();
  const screen = usePurchasesScreen(cardId);
  const categoriesQuery = useCategories();
  const { notice, showNotice } = useNotice();
  const suggestionOffer = useRuleSuggestionOffer(showNotice);
  const pickCategory = usePickCategory({ showNotice, suggestionOffer });
  const [openPurchaseId, setOpenPurchaseId] = useState<string | null>(null);
  const summary = screen.summary.data;
  const isReady = !screen.isError && !screen.isPending;

  return (
    <div className="space-y-6">
      {screen.isPending && !screen.isError ? <OverviewSkeleton /> : null}
      {isReady && summary && summary.activeCount > 0 ? (
        <CommitmentOverview summary={summary} />
      ) : null}
      <section aria-labelledby="active-purchases-title" className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="active-purchases-title" className="font-display text-lg font-semibold">
            Em andamento
          </h2>
          <CardFilter cards={cards} cardId={cardId} onChange={chooseCard} />
        </header>
        <PurchasesContent screen={screen} cardId={cardId} onOpen={setOpenPurchaseId} />
      </section>
      <TransactionDetailHost
        purchaseId={openPurchaseId}
        categories={categoriesQuery.data ?? NO_CATEGORIES}
        showNotice={showNotice}
        onClose={() => setOpenPurchaseId(null)}
        onPickCategory={pickCategory}
      />
      <NoticeRegion notice={notice} />
      <RuleSuggestionPrompt offer={suggestionOffer} />
    </div>
  );
}
