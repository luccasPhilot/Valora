import { Layers } from 'lucide-react';

import type { InstallmentMonth } from '@/lib/api/credit-card-bills';

import { DashboardSection, SectionEmpty, SectionLink } from '../dashboard/dashboard-section';
import { BillMonthBars } from '../installment-purchases/bill-month-bars';

interface FutureInstallmentsProps {
  accountId: string;
  months: readonly InstallmentMonth[];
}

/** Parcelas de compras parceladas que ainda vão chegar, somadas pelo mês da fatura. */
export function FutureInstallments({ accountId, months }: FutureInstallmentsProps) {
  return (
    <DashboardSection
      title="Parcelas futuras"
      icon={Layers}
      action={
        <SectionLink to={`/parcelamentos?cartao=${accountId}`}>Ver parcelamentos</SectionLink>
      }
    >
      {months.length === 0 ? (
        <SectionEmpty message="Nenhuma compra parcelada em andamento neste cartão." />
      ) : (
        <>
          <BillMonthBars months={months} />
          <p className="text-xs text-muted-foreground">
            Previsão a partir das parcelas já cobradas. Compras novas ficam de fora.
          </p>
        </>
      )}
    </DashboardSection>
  );
}
