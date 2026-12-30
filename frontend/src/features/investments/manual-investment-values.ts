import type {
  ContractedRate,
  ManualInvestmentChanges,
  ManualInvestmentInput,
  ManualInvestmentType,
} from '@/lib/api/investments';
import { formatDate } from '@/lib/format';
import { editAmountField } from '@/lib/hidden-amount';
import { digitsToCents } from '@/lib/money-digits';

import { investmentTypeInfo } from './investment-labels';
import {
  isSameRate,
  NO_RATE,
  rateErrorOf,
  type RateFormValues,
  rateFormValuesOf,
  toContractedRate,
} from './manual-rate';

/** Passados tantos dias sem atualizar, a posição manual é chamada de "Desatualizada". */
export const STALE_AFTER_DAYS = 30;
export const MAX_TEXT_LENGTH = 60;

const MILLISECONDS_PER_DAY = 86_400_000;
const DEFAULT_TYPE: ManualInvestmentType = 'FIXED_INCOME';
const TYPE_ORDER: readonly ManualInvestmentType[] = [
  'FIXED_INCOME',
  'MUTUAL_FUND',
  'EQUITY',
  'ETF',
  'CRYPTO',
  'OTHER',
];

export const MANUAL_TYPE_OPTIONS = TYPE_ORDER.map((type) => ({
  value: type,
  label: investmentTypeInfo(type).label,
}));

function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const from = Date.parse(`${fromIsoDate}T00:00:00Z`);
  const to = Date.parse(`${toIsoDate}T00:00:00Z`);
  return Math.floor((to - from) / MILLISECONDS_PER_DAY);
}

export interface ManualUpdateInfo {
  /** "Atualizado em 10/11/2026". */
  readonly text: string;
  readonly isStale: boolean;
}

/** Quando o valor foi informado pela última vez e se já passou do prazo. Sem data, só avisa. */
export function describeManualUpdate(
  balanceUpdatedOn: string | null,
  today: string,
): ManualUpdateInfo {
  if (balanceUpdatedOn === null) return { text: 'Sem data de atualização', isStale: true };
  return {
    text: `Atualizado em ${formatDate(balanceUpdatedOn)}`,
    isStale: daysBetween(balanceUpdatedOn, today) > STALE_AFTER_DAYS,
  };
}

export interface ManualInvestmentFormValues extends RateFormValues {
  readonly name: string;
  readonly institutionName: string;
  readonly type: ManualInvestmentType;
  /** Só os dígitos do campo de valor ("250000" é R$ 2.500,00); vazio é "sem valor". */
  readonly digits: string;
  /** Os dígitos do valor aplicado; vazio é "não informado". */
  readonly appliedDigits: string;
  /** AAAA-MM-DD; vazio é "sem vencimento". */
  readonly dueDate: string;
}

export const EMPTY_FORM_VALUES: ManualInvestmentFormValues = {
  name: '',
  institutionName: '',
  type: DEFAULT_TYPE,
  digits: '',
  appliedDigits: '',
  dueDate: '',
  ...NO_RATE,
};

export type ManualInvestmentField = 'name' | 'institutionName' | 'balance' | 'rate';
export type ManualInvestmentErrors = Partial<Record<ManualInvestmentField, string>>;

function isManualType(type: string): type is ManualInvestmentType {
  return TYPE_ORDER.some((manualType) => manualType === type);
}

export interface StoredManualInvestment {
  readonly name: string;
  readonly institutionName: string;
  readonly type: string;
  readonly balanceCents: number;
  readonly appliedCents: number | null;
  readonly contractedRate: ContractedRate | null;
  readonly dueDate: string | null;
}

/** O que o formulário mostra ao editar; com valores ocultos os campos em reais começam vazios. */
export function formValuesOf(
  investment: StoredManualInvestment,
  areValuesHidden: boolean,
): ManualInvestmentFormValues {
  return {
    name: investment.name,
    institutionName: investment.institutionName,
    type: isManualType(investment.type) ? investment.type : DEFAULT_TYPE,
    digits: editAmountField({ cents: investment.balanceCents, areValuesHidden }).initialDigits,
    appliedDigits: editAmountField({ cents: investment.appliedCents ?? 0, areValuesHidden })
      .initialDigits,
    dueDate: investment.dueDate ?? '',
    ...rateFormValuesOf(investment.contractedRate),
  };
}

export function validateEdit(values: ManualInvestmentFormValues): ManualInvestmentErrors {
  const errors: ManualInvestmentErrors = {};
  if (values.name.trim() === '') errors.name = 'Informe o nome do investimento';
  if (values.institutionName.trim() === '') errors.institutionName = 'Informe a instituição';
  const rateError = rateErrorOf(values);
  if (rateError) errors.rate = rateError;
  return errors;
}

export function validateCreate(values: ManualInvestmentFormValues): ManualInvestmentErrors {
  const errors = validateEdit(values);
  if (digitsToCents(values.digits) <= 0) errors.balance = 'Informe um valor maior que zero';
  return errors;
}

function toOptionalCents(digits: string): number | null {
  return digits === '' ? null : digitsToCents(digits);
}

export function toCreateInput(values: ManualInvestmentFormValues): ManualInvestmentInput {
  return {
    name: values.name.trim(),
    institutionName: values.institutionName.trim(),
    type: values.type,
    balanceCents: digitsToCents(values.digits),
    appliedCents: toOptionalCents(values.appliedDigits),
    contractedRate: toContractedRate(values),
    dueDate: values.dueDate || null,
  };
}

/**
 * Só o que mudou. O valor só vai quando o campo foi preenchido: vazio quer dizer "manter", que é
 * o caso de valores ocultos. Assim renomear nunca mexe na data da última atualização.
 * Já o valor aplicado, a taxa e o vencimento são opcionais: limpar um deles o remove (`null`). Com
 * valores ocultos o aplicado também abre vazio, então deixá-lo vazio não é uma mudança.
 */
export function toEditChanges(
  values: ManualInvestmentFormValues,
  initial: ManualInvestmentFormValues,
): ManualInvestmentChanges {
  const name = values.name.trim();
  const institutionName = values.institutionName.trim();
  const hasNewValue = values.digits !== '' && values.digits !== initial.digits;
  const contractedRate = toContractedRate(values);
  return {
    ...(name !== initial.name ? { name } : {}),
    ...(institutionName !== initial.institutionName ? { institutionName } : {}),
    ...(values.type !== initial.type ? { type: values.type } : {}),
    ...(hasNewValue ? { balanceCents: digitsToCents(values.digits) } : {}),
    ...(values.appliedDigits !== initial.appliedDigits
      ? { appliedCents: toOptionalCents(values.appliedDigits) }
      : {}),
    ...(isSameRate(contractedRate, toContractedRate(initial)) ? {} : { contractedRate }),
    ...(values.dueDate !== initial.dueDate ? { dueDate: values.dueDate || null } : {}),
  };
}
