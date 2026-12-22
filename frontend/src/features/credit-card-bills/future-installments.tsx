import { Layers } from 'lucide-react';

import { Money } from '@/components/money';
import type { CardBills, CurrentBillInstallments } from '@/lib/api/credit-card-bills';
import { formatMonthYear } from '@/lib/format';

import { DashboardSection, SectionEmpty, SectionLink } from '../dashboard/dashboard-section';
import { BillMonthList } from '../installment-purchases/bill-month-list';

/** Sem esta frase, parece que falta um mês na lista: a parcela dele já está na fatura atual. */
function CurrentBillNote({ month, totalCents }: CurrentBillInstallments) {
  return (
    <p className="text-sm text-muted-foreground">
      <Money cents={totalCents} /> em parcelas de {formatMonthYear(month.slice(0, 7))} já estão na
      fatura atual.
    </p>
  );
}

function InstallmentsContent({ card }: { card: CardBills }) {
  const { currentBillInstallments, futureInstallments } = card;
  if (currentBillInstallments === null && futureInstallments.length === 0) {
    return <SectionEmpty message="Nenhuma compra parcelada em andamento neste cartão." />;
  }
  return (
    <>
      {currentBillInstallments ? <CurrentBillNote {...currentBillInstallments} /> : null}
      {futureInstallments.length === 0 ? (
        <p className="text-sm">Nenhuma parcela depois dela.</p>
      ) : (
        <>
          <BillMonthList months={futureInstallments} />
          <p className="text-xs text-muted-foreground">
            Previsão a partir das parcelas já cobradas. Compras novas ficam de fora.
          </p>
        </>
      )}
    </>
  );
}

/** Parcelas de compras parceladas que ainda vão chegar, somadas pelo mês da fatura. */
export function FutureInstallments({ card }: { card: CardBills }) {
  return (
    <DashboardSection
      title="Parcelas futuras"
      icon={Layers}
      action={
        <SectionLink to={`/parcelamentos?cartao=${card.accountId}`}>Ver parcelamentos</SectionLink>
      }
    >
      <InstallmentsContent card={card} />
    </DashboardSection>
  );
}
