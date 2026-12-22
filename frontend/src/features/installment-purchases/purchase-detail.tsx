import {
  CircleCheck,
  CircleDashed,
  History,
  type LucideIcon,
  Receipt,
  SearchX,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Money } from '@/components/money';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { RowsSkeleton } from '@/components/states/skeletons';
import { Progress } from '@/components/ui/progress';
import type { Installment, InstallmentPurchaseDetail } from '@/lib/api/installment-purchases';
import { ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';

import { useInstallmentPurchase } from './installment-purchases-queries';
import { PurchaseIcon } from './purchase-icon';
import { billLabel, cardLabel, paidPercentOf } from './purchase-labels';

const NOT_FOUND_CODE = 'NOT_FOUND';

interface StatusDisplay {
  readonly icon: LucideIcon;
  readonly label: string;
  /** Só o ícone usa a cor do status; o texto fica neutro. */
  readonly iconClass: string;
}

function statusDisplayOf(installment: Installment): StatusDisplay {
  if (installment.isPaid) {
    return { icon: CircleCheck, label: 'Paga', iconClass: 'text-status-ok' };
  }
  if (installment.status === 'received') {
    return { icon: Receipt, label: 'Na fatura', iconClass: 'text-primary' };
  }
  return { icon: CircleDashed, label: 'Prevista', iconClass: 'text-muted-foreground' };
}

function InstallmentPeriod({ installment }: { installment: Installment }) {
  if (installment.billMonth === null) {
    return (
      <span className="inline-flex items-center gap-1">
        <History className="size-3.5 shrink-0" aria-hidden="true" />
        Antes do histórico
      </span>
    );
  }
  return (
    <>
      {billLabel(installment.billMonth)}
      {installment.isEstimated ? ' · estimada' : null}
    </>
  );
}

function InstallmentContent({ installment }: { installment: Installment }) {
  const status = statusDisplayOf(installment);
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">Parcela {installment.number}</span>
        <span className="block text-xs text-muted-foreground">
          <InstallmentPeriod installment={installment} />
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold whitespace-nowrap tabular-nums">
          <Money cents={installment.amountCents} />
        </span>
        <span className="flex items-center justify-end gap-1 text-xs">
          <status.icon className={`size-3.5 shrink-0 ${status.iconClass}`} aria-hidden="true" />
          {status.label}
        </span>
      </span>
    </>
  );
}

interface InstallmentRowProps {
  installment: Installment;
  isCurrent: boolean;
  onOpenTransaction: (transactionId: string) => void;
}

const ROW_CLASSES = 'flex min-h-14 w-full items-center gap-3 rounded-md px-3 py-2 text-left';

function InstallmentRow({ installment, isCurrent, onOpenTransaction }: InstallmentRowProps) {
  const { transactionId } = installment;
  const background = isCurrent ? 'bg-secondary' : '';
  return (
    <li aria-current={isCurrent ? 'step' : undefined}>
      {transactionId === null ? (
        <div className={`${ROW_CLASSES} ${background}`}>
          <InstallmentContent installment={installment} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onOpenTransaction(transactionId)}
          className={`${ROW_CLASSES} ${background} outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}
        >
          <InstallmentContent installment={installment} />
        </button>
      )}
    </li>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

function PurchaseHeader({ purchase }: { purchase: InstallmentPurchaseDetail }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <PurchaseIcon purchase={purchase} />
        <div className="min-w-0">
          <p className="text-sm font-medium break-words">{purchase.description}</p>
          <p className="font-display text-3xl font-bold tabular-nums">
            <Money cents={-purchase.totalCents} isSigned />
          </p>
        </div>
      </div>
      <div className="text-sm text-muted-foreground">
        <p>
          {purchase.installmentTotal}x de <Money cents={purchase.installmentCents} /> · parcela{' '}
          {purchase.currentNumber} de {purchase.installmentTotal}
        </p>
        <p>Comprada em {formatDate(purchase.purchaseDate)}</p>
      </div>
    </div>
  );
}

function PaidProgress({ purchase }: { purchase: InstallmentPurchaseDetail }) {
  const paidText = `${String(purchase.paidCount)} de ${String(purchase.installmentTotal)}`;
  return (
    <div className="space-y-2">
      <p className="flex justify-between gap-3 text-sm">
        <span>Parcelas pagas</span>
        <span className="font-semibold tabular-nums">{paidText}</span>
      </p>
      <Progress
        value={paidPercentOf(purchase)}
        aria-label="Parcelas pagas"
        aria-valuetext={paidText}
        indicatorClassName="bg-primary"
      />
      <p className="flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground tabular-nums">
        <span>
          Pago <Money cents={purchase.paidCents} />
        </span>
        <span>
          Falta <Money cents={purchase.remainingCents} />
        </span>
      </p>
    </div>
  );
}

interface PurchaseDetailProps {
  /** O id da compra ou de qualquer parcela recebida dela. */
  purchaseId: string;
  onOpenTransaction: (transactionId: string) => void;
}

/** O conteúdo do painel da compra: total, progresso e todas as parcelas, da primeira à última. */
export function PurchaseDetail({ purchaseId, onOpenTransaction }: PurchaseDetailProps) {
  const purchaseQuery = useInstallmentPurchase(purchaseId);

  if (purchaseQuery.isPending) {
    return (
      <div role="status" aria-label="Carregando">
        <RowsSkeleton />
      </div>
    );
  }
  if (purchaseQuery.isError && !purchaseQuery.data) {
    const { error } = purchaseQuery;
    return error instanceof ApiError && error.code === NOT_FOUND_CODE ? (
      <EmptyState
        icon={SearchX}
        title="Compra não encontrada"
        description="Ela pode ter mudado na última sincronização. Feche e abra de novo pela lista."
      />
    ) : (
      <ErrorState
        message="Não foi possível carregar esta compra."
        onRetry={() => void purchaseQuery.refetch()}
      />
    );
  }

  const purchase = purchaseQuery.data;
  return (
    <div className="space-y-5">
      <PurchaseHeader purchase={purchase} />
      <PaidProgress purchase={purchase} />
      <section aria-labelledby="purchase-installments-title" className="space-y-2">
        <h3 id="purchase-installments-title" className="font-display text-lg font-semibold">
          Parcelas
        </h3>
        <ol className="-mx-3 space-y-1">
          {purchase.installments.map((installment) => (
            <InstallmentRow
              key={installment.number}
              installment={installment}
              isCurrent={installment.number === purchase.currentNumber}
              onOpenTransaction={onOpenTransaction}
            />
          ))}
        </ol>
      </section>
      <dl className="divide-y divide-border">
        <DetailRow label="Categoria">{purchase.category?.name ?? 'Sem categoria'}</DetailRow>
        <DetailRow label="Cartão">{cardLabel(purchase.card)}</DetailRow>
      </dl>
    </div>
  );
}
