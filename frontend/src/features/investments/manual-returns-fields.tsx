import { ValueChange } from '@/components/cards/value-change';
import { MoneyInput } from '@/components/money-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import type { InvestmentGain } from '@/lib/api/investments';
import { describedBy } from '@/lib/described-by';

import { FieldError } from './field-error';
import type {
  ManualInvestmentErrors,
  ManualInvestmentFormValues,
} from './manual-investment-values';
import { isRateKind, RATE_KIND_OPTIONS, type RateKind } from './manual-rate';

const APPLIED_HINT =
  'A soma do que você colocou. Deixe em branco se o investimento paga juros ou parcelas no caminho: o que já foi pago não entra na conta.';
const HIDDEN_APPLIED_HINT =
  'A soma do que você colocou. Valores ocultos: em branco, o valor salvo não muda.';
const RATE_HINT = 'Taxa bruta do contrato, ao ano.';
const IPCA_HINT = 'Com IPCA +, a conta usa o IPCA dos últimos 12 meses.';
// "500,00" é o maior percentual aceito.
const MAX_PERCENT_LENGTH = 6;

type ChangeValues = (
  next: Partial<ManualInvestmentFormValues>,
  field?: keyof ManualInvestmentErrors,
) => void;

interface RateFieldProps {
  fieldId: string;
  rateKind: RateKind;
  ratePercent: string;
  error: string | undefined;
  onChange: ChangeValues;
}

function RateField({ fieldId, rateKind, ratePercent, error, onChange }: RateFieldProps) {
  const hintId = `${fieldId}-rate-hint`;
  const errorId = `${fieldId}-rate-error`;
  return (
    <div className="space-y-2">
      <Label htmlFor={`${fieldId}-rate`}>Taxa</Label>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Select
            id={`${fieldId}-rate`}
            value={rateKind}
            aria-describedby={hintId}
            onChange={(event) => {
              if (isRateKind(event.target.value))
                onChange({ rateKind: event.target.value }, 'rate');
            }}
          >
            {RATE_KIND_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        {rateKind === 'none' ? null : (
          <div className="relative w-28 shrink-0">
            <Input
              aria-label="Percentual da taxa"
              inputMode="decimal"
              autoComplete="off"
              maxLength={MAX_PERCENT_LENGTH}
              value={ratePercent}
              onChange={(event) => onChange({ ratePercent: event.target.value }, 'rate')}
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy([hintId, Boolean(error) && errorId])}
              className="pr-8 text-right tabular-nums"
            />
            <span
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
              aria-hidden="true"
            >
              %
            </span>
          </div>
        )}
      </div>
      <FieldError id={errorId} message={error} />
      <p id={hintId} className="text-sm text-muted-foreground">
        {rateKind === 'ipca_plus' ? `${RATE_HINT} ${IPCA_HINT}` : RATE_HINT}
      </p>
    </div>
  );
}

interface ManualReturnsFieldsProps {
  fieldId: string;
  values: ManualInvestmentFormValues;
  rateError: string | undefined;
  /** Quanto a posição salva já rendeu; nulo ao criar ou sem valor aplicado. */
  gain: InvestmentGain | null;
  /** Na edição com "Ocultar valores", o campo do aplicado abre vazio e vazio quer dizer "manter". */
  isAppliedHidden: boolean;
  onChange: ChangeValues;
}

/** Os três campos opcionais da posição manual: com eles, ela entra nas contas de rendimento. */
export function ManualReturnsFields({
  fieldId,
  values,
  rateError,
  gain,
  isAppliedHidden,
  onChange,
}: ManualReturnsFieldsProps) {
  return (
    <div
      role="group"
      aria-labelledby={`${fieldId}-returns`}
      aria-describedby={`${fieldId}-returns-hint`}
      className="space-y-5 border-t pt-5"
    >
      <div className="space-y-1">
        <p id={`${fieldId}-returns`} className="text-sm font-semibold">
          Rendimento (opcional)
        </p>
        <p id={`${fieldId}-returns-hint`} className="text-sm text-muted-foreground">
          Preencha para ver quanto a posição rende e quando ela vence.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-applied`}>Valor aplicado</Label>
        <MoneyInput
          id={`${fieldId}-applied`}
          digits={values.appliedDigits}
          onDigitsChange={(appliedDigits) => onChange({ appliedDigits })}
          aria-describedby={`${fieldId}-applied-hint`}
          className="h-11 font-sans text-base font-medium tracking-normal lg:text-sm"
        />
        {gain ? <ValueChange change={gain} label="desde a aplicação" kind="result" /> : null}
        <p id={`${fieldId}-applied-hint`} className="text-sm text-muted-foreground">
          {isAppliedHidden ? HIDDEN_APPLIED_HINT : APPLIED_HINT}
        </p>
      </div>
      <RateField
        fieldId={fieldId}
        rateKind={values.rateKind}
        ratePercent={values.ratePercent}
        error={rateError}
        onChange={onChange}
      />
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-due-date`}>Vencimento</Label>
        <Input
          id={`${fieldId}-due-date`}
          type="date"
          value={values.dueDate}
          onChange={(event) => onChange({ dueDate: event.target.value })}
        />
      </div>
    </div>
  );
}
