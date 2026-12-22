import type { InstallmentPurchase } from '@/lib/api/installment-purchases';
import { formatMonthYear } from '@/lib/format';

interface CardIdentity {
  readonly name: string;
  readonly lastDigits: string | null;
}

/** "GOLD final 1967", ou só o nome quando o banco não informa o final. */
export function cardLabel({ name, lastDigits }: CardIdentity): string {
  return lastDigits ? `${name} final ${lastDigits}` : name;
}

/** "Fatura de jan. 2027", a partir do dia 1 do mês da fatura. */
export function billLabel(billMonth: string): string {
  return `Fatura de ${formatMonthYear(billMonth.slice(0, 7))}`;
}

const FULL_PERCENT = 100;

export function paidPercentOf(purchase: InstallmentPurchase): number {
  return Math.round((purchase.paidCount / purchase.installmentTotal) * FULL_PERCENT);
}
