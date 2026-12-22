import { type ComponentProps, useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormPanel } from '@/components/form-panel';
import { ErrorState } from '@/components/states/error-state';
import { RowsSkeleton } from '@/components/states/skeletons';
import type { Notice } from '@/hooks/use-notice';
import type { Category } from '@/lib/api/categories';
import type { DuplicateResolution, Transaction } from '@/lib/api/transactions';

import { PurchaseDetail } from '../installment-purchases/purchase-detail';
import { useNewTransaction } from './new-transaction/new-transaction-provider';
import { TransactionDetail } from './transaction-detail';
import { useDeleteTransaction, useResolveDuplicate, useTransaction } from './transactions-queries';

const DUPLICATE_RESOLUTION_MESSAGES: Readonly<Record<DuplicateResolution, string>> = {
  merge: 'Transações juntadas. Ficou a do banco, com a sua categoria.',
  keep_both: 'Mantivemos as duas transações.',
};

const PANEL_TEXTS = {
  transaction: {
    title: 'Detalhes da transação',
    description: 'Veja os dados completos, troque a categoria e escreva uma nota ou etiquetas.',
  },
  purchase: {
    title: 'Compra parcelada',
    description: 'Veja o que já foi pago, o que falta e a fatura de cada parcela.',
  },
} as const;

/** O que o painel mostra: a compra e as parcelas dela se abrem uma a partir da outra. */
interface PanelView {
  readonly kind: 'transaction' | 'purchase';
  readonly id: string;
}

// O painel é um só: ao trocar a transação pela compra, a rolagem volta para o topo.
function scrollPanelToTop(content: HTMLDivElement | null) {
  const panel = content?.closest('[role="dialog"]');
  if (panel) panel.scrollTop = 0;
}

function initialViewOf(
  transaction: Transaction | undefined,
  purchaseId: string | null,
): PanelView | null {
  if (transaction) return { kind: 'transaction', id: transaction.id };
  return purchaseId ? { kind: 'purchase', id: purchaseId } : null;
}

interface TransactionDetailHostProps {
  /** A transação aberta pela lista; a tela de Parcelamentos abre pela compra (`purchaseId`). */
  transaction?: Transaction | undefined;
  purchaseId?: string | null;
  categories: readonly Category[];
  showNotice: (notice: Notice) => void;
  onClose: () => void;
  onPickCategory: (transaction: Transaction, category: Category, applyAlways: boolean) => void;
}

/**
 * O painel de detalhe da transação, com as ações dele (editar, excluir e conferir a duplicata), e da
 * compra parcelada a que ela pertence.
 */
export function TransactionDetailHost({
  transaction,
  purchaseId = null,
  categories,
  showNotice,
  onClose,
  onPickCategory,
}: TransactionDetailHostProps) {
  const [followedView, setFollowedView] = useState<PanelView | null>(null);
  const view = followedView ?? initialViewOf(transaction, purchaseId);
  const deleteTransaction = useDeleteTransaction();
  const resolveDuplicate = useResolveDuplicate();
  const { openNewTransaction } = useNewTransaction();
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);

  function closePanel() {
    setFollowedView(null);
    onClose();
  }

  function pickCategory(picked: Transaction, category: Category, applyAlways: boolean) {
    closePanel();
    onPickCategory(picked, category, applyAlways);
  }

  function editTransaction(picked: Transaction) {
    closePanel();
    openNewTransaction({ transaction: picked });
  }

  function confirmDelete(picked: Transaction) {
    deleteTransaction.mutate(picked, {
      onSuccess: () => {
        setTransactionToDelete(null);
        closePanel();
        showNotice({ tone: 'success', message: 'Transação excluída.' });
      },
    });
  }

  function resolve(picked: Transaction, action: DuplicateResolution) {
    resolveDuplicate.mutate(
      { transaction: picked, action },
      {
        onSuccess: () => {
          closePanel();
          showNotice({ tone: 'success', message: DUPLICATE_RESOLUTION_MESSAGES[action] });
        },
        onError: () =>
          showNotice({ tone: 'error', message: 'Não foi possível resolver. Tente de novo.' }),
      },
    );
  }

  return (
    <>
      <FormPanel
        open={view !== null}
        onOpenChange={(isOpen) => (isOpen ? undefined : closePanel())}
        {...PANEL_TEXTS[view?.kind ?? 'transaction']}
      >
        {view ? (
          <div key={`${view.kind}-${view.id}`} ref={scrollPanelToTop}>
            {view.kind === 'purchase' ? (
              <PurchaseDetail
                purchaseId={view.id}
                onOpenTransaction={(id) => setFollowedView({ kind: 'transaction', id })}
              />
            ) : (
              <TransactionView
                transactionId={view.id}
                loaded={transaction}
                categories={categories}
                isResolvingDuplicate={resolveDuplicate.isPending}
                onPickCategory={pickCategory}
                onEdit={editTransaction}
                onDelete={(picked) => {
                  deleteTransaction.reset();
                  setTransactionToDelete(picked);
                }}
                onResolveDuplicate={resolve}
                onOpenPurchase={(id) => setFollowedView({ kind: 'purchase', id })}
              />
            )}
          </div>
        ) : null}
      </FormPanel>
      <ConfirmDialog
        open={transactionToDelete !== null}
        onOpenChange={(isOpen) => (isOpen ? undefined : setTransactionToDelete(null))}
        title="Excluir esta transação?"
        description="Ela some da lista e dos totais. Não dá para desfazer."
        confirmLabel="Excluir"
        isPending={deleteTransaction.isPending}
        errorMessage={deleteTransaction.isError ? 'Não foi possível excluir. Tente de novo.' : null}
        onConfirm={() => transactionToDelete && confirmDelete(transactionToDelete)}
      />
    </>
  );
}

interface TransactionViewProps extends Omit<
  ComponentProps<typeof TransactionDetail>,
  'transaction'
> {
  transactionId: string;
  /** A transação que a tela já tem na lista: evita buscar de novo e acompanha as mudanças dela. */
  loaded: Transaction | undefined;
}

/** A transação da lista, ou buscada pelo id quando foi aberta por uma parcela da compra. */
function TransactionView({ transactionId, loaded, ...detailProps }: TransactionViewProps) {
  const isLoaded = loaded?.id === transactionId;
  const transactionQuery = useTransaction(isLoaded ? null : transactionId);
  const transaction = isLoaded ? loaded : transactionQuery.data;

  if (transaction) return <TransactionDetail transaction={transaction} {...detailProps} />;
  if (transactionQuery.isError) {
    return (
      <ErrorState
        message="Não foi possível carregar esta transação."
        onRetry={() => void transactionQuery.refetch()}
      />
    );
  }
  return (
    <div role="status" aria-label="Carregando">
      <RowsSkeleton />
    </div>
  );
}
