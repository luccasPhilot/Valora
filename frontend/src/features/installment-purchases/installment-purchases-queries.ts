import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import {
  getInstallmentPurchase,
  getInstallmentSummary,
  type InstallmentPurchaseQuery,
  listInstallmentPurchases,
} from '@/lib/api/installment-purchases';
import { queryKeys } from '@/lib/query-keys';

const FIRST_PAGE = 1;

// Ao trocar o cartão, a tela mantém o que já mostrava até a resposta nova chegar, sem piscar.

/** As compras de uma situação e de um cartão; cada página pedida continua a mesma lista. */
export function useInstallmentPurchases(query: InstallmentPurchaseQuery) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.installmentPurchases, 'list', query],
    queryFn: ({ pageParam }) => listInstallmentPurchases(query, pageParam),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: ({ pagination }) =>
      pagination.page * pagination.limit < pagination.total ? pagination.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

export function useInstallmentSummary(accountId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.installmentPurchases, 'summary', accountId],
    queryFn: () => getInstallmentSummary(accountId),
    placeholderData: keepPreviousData,
  });
}

export function useInstallmentPurchase(purchaseId: string) {
  return useQuery({
    queryKey: [...queryKeys.installmentPurchases, 'detail', purchaseId],
    queryFn: () => getInstallmentPurchase(purchaseId),
  });
}
