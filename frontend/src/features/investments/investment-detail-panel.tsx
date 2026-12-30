import type { ReactNode } from 'react';

import { ValueChange } from '@/components/cards/value-change';
import { FormPanel } from '@/components/form-panel';
import { Money } from '@/components/money';
import { TonedMoney } from '@/components/toned-money';
import type { InvestmentItem } from '@/lib/api/investments';
import { formatPercent } from '@/lib/format';

import { TermText } from './inline-terms';
import { detailFactsOf, statementLinesOf } from './investment-detail';
import { describeOrigin } from './investment-labels';

const FULL_PERCENT = 100;

interface DetailRowProps {
  label: string;
  note?: string | undefined;
  children: ReactNode;
}

function DetailRow({ label, note, children }: DetailRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium break-words tabular-nums">
        {children}
        {note ? (
          <span className="block text-xs font-normal text-muted-foreground">{note}</span>
        ) : null}
      </dd>
    </div>
  );
}

function DetailHeader({ item }: { item: InvestmentItem }) {
  return (
    <div className="space-y-1">
      <p className="font-display text-3xl font-bold tabular-nums">
        <Money cents={item.balanceCents} />
      </p>
      {item.gain ? (
        <ValueChange change={item.gain} label="desde a aplicação" kind="result" />
      ) : null}
      <p className="text-sm text-muted-foreground">
        {formatPercent(item.percent / FULL_PERCENT)} da carteira
      </p>
    </div>
  );
}

interface StatementProps {
  item: InvestmentItem;
  appliedCents: number;
}

/** A conta por extenso, do aplicado ao líquido, para o percentual da lista não ficar sem explicação. */
function Statement({ item, appliedCents }: StatementProps) {
  return (
    <dl className="divide-y divide-border">
      <DetailRow label="Valor aplicado">
        <Money cents={appliedCents} />
      </DetailRow>
      {statementLinesOf(item, appliedCents).map(({ label, cents, kind }) => (
        <DetailRow key={label} label={label}>
          <TonedMoney cents={cents} kind={kind} isSigned />
        </DetailRow>
      ))}
      <DetailRow label="Valor líquido">
        <span className="font-semibold">
          <Money cents={item.balanceCents} />
        </span>
      </DetailRow>
    </dl>
  );
}

function ReturnsSection({ item }: { item: InvestmentItem }) {
  return (
    <section aria-labelledby="investment-returns-title" className="space-y-2">
      <h3 id="investment-returns-title" className="font-display text-lg font-semibold">
        Rendimento
      </h3>
      {item.appliedCents === null ? (
        <p className="text-sm text-muted-foreground">
          O banco não informa quanto foi aplicado, por isso não dá para calcular quanto já rendeu.
        </p>
      ) : (
        <Statement item={item} appliedCents={item.appliedCents} />
      )}
      {item.paysCoupon ? (
        <p className="text-sm text-muted-foreground">
          Este título paga juros no caminho. Os juros que você já recebeu caíram na sua conta e não
          entram neste rendimento.
        </p>
      ) : null}
    </section>
  );
}

interface InvestmentDetailPanelProps {
  /** A última posição aberta: continua na tela enquanto o painel fecha. Nula antes da primeira. */
  item: InvestmentItem | null;
  isOpen: boolean;
  /** AAAA-MM-DD de hoje: decide entre "Vence em" e "Venceu em". */
  today: string;
  onClose: () => void;
}

/** O detalhe de uma posição do Open Finance: quanto rende, a conta do rendimento e o contrato. Só leitura. */
export function InvestmentDetailPanel({
  item,
  isOpen,
  today,
  onClose,
}: InvestmentDetailPanelProps) {
  if (item === null) return null;
  return (
    <FormPanel
      open={isOpen}
      onOpenChange={(nextIsOpen) => {
        if (!nextIsOpen) onClose();
      }}
      title={item.name}
      description={describeOrigin(item)}
      shouldReturnFocusOnClose
    >
      <div className="space-y-5">
        <DetailHeader item={item} />
        <dl className="divide-y divide-border">
          {detailFactsOf(item, today).map(({ label, value, note }) => (
            <DetailRow key={label} label={label} note={note}>
              <TermText term={value} />
            </DetailRow>
          ))}
        </dl>
        <ReturnsSection item={item} />
      </div>
    </FormPanel>
  );
}
