import { History } from 'lucide-react';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { NoticeRegion } from '@/components/notice-region';
import { Button } from '@/components/ui/button';
import { useNotice } from '@/hooks/use-notice';
import type { HeldConnection } from '@/lib/api/investments';
import { formatDate } from '@/lib/format';

import { useConfirmRedemption, useInvestments } from './investments-queries';

const REDEEMED_LABEL = 'Resgatei tudo';
const REDEMPTION_ERROR_MESSAGE = 'Não foi possível confirmar o resgate. Tente de novo.';

function noticeText({ institutionName, positionsCount, valuesDate }: HeldConnection): string {
  const day = formatDate(valuesDate);
  return positionsCount === 1
    ? `1 investimento do ${institutionName} não veio. Mostrando o valor de ${day}.`
    : `${String(positionsCount)} investimentos do ${institutionName} não vieram. Mostrando os valores de ${day}.`;
}

function redemptionText({ institutionName, positionsCount }: HeldConnection): string {
  const zeroed =
    positionsCount === 1
      ? 'O investimento que não veio vai a zero no Valora.'
      : `Os ${String(positionsCount)} investimentos que não vieram vão a zero no Valora.`;
  return `${zeroed} Os outros do ${institutionName} continuam. Nada é feito no banco, e o histórico continua na evolução do patrimônio.`;
}

interface HeldBannerProps {
  connection: HeldConnection;
  onRedeemed: () => void;
}

function HeldBanner({ connection, onRedeemed }: HeldBannerProps) {
  return (
    <div
      role="status"
      className="flex min-h-11 w-full flex-wrap items-center gap-3 rounded-lg bg-warning-surface px-4 py-3 text-sm font-medium text-warning"
    >
      <History className="size-5 shrink-0" aria-hidden="true" />
      {/* A largura mínima faz o botão descer para a linha de baixo em vez de espremer o texto. */}
      <p className="min-w-40 flex-1">{noticeText(connection)}</p>
      <Button
        type="button"
        variant="outline"
        className="shrink-0 max-[420px]:w-full"
        onClick={onRedeemed}
      >
        {REDEEMED_LABEL}
      </Button>
    </div>
  );
}

/** Confirmação do resgate total; fica fora da faixa, que some assim que o resgate é gravado. */
function useRedemption() {
  const confirmRedemption = useConfirmRedemption();
  const { notice, showNotice } = useNotice();
  const [target, setTarget] = useState<HeldConnection | null>(null);

  function confirm() {
    if (!target) return;
    confirmRedemption.mutate(target.connectionId, {
      onSuccess: () => {
        setTarget(null);
        showNotice({
          tone: 'success',
          message: `Investimentos mantidos do ${target.institutionName} zerados`,
        });
      },
    });
  }

  return {
    notice,
    target,
    isPending: confirmRedemption.isPending,
    errorMessage: confirmRedemption.isError ? REDEMPTION_ERROR_MESSAGE : null,
    ask: (connection: HeldConnection) => {
      confirmRedemption.reset();
      setTarget(connection);
    },
    cancel: () => setTarget(null),
    confirm,
  };
}

/** Os bancos que deixaram de mandar os investimentos: de quando são os valores e "Resgatei tudo". */
export function HeldInvestments() {
  const heldConnections = useInvestments().data?.heldConnections ?? [];
  const redemption = useRedemption();
  // Se o banco voltou enquanto a confirmação estava aberta, não há mais o que confirmar.
  const target = heldConnections.find(
    ({ connectionId }) => connectionId === redemption.target?.connectionId,
  );
  return (
    <>
      {heldConnections.map((connection) => (
        <HeldBanner
          key={connection.connectionId}
          connection={connection}
          onRedeemed={() => redemption.ask(connection)}
        />
      ))}
      <ConfirmDialog
        open={target !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) redemption.cancel();
        }}
        title={`Resgatou tudo do ${redemption.target?.institutionName ?? 'banco'}?`}
        description={redemption.target ? redemptionText(redemption.target) : ''}
        confirmLabel={REDEEMED_LABEL}
        confirmVariant="default"
        isPending={redemption.isPending}
        errorMessage={redemption.errorMessage}
        onConfirm={redemption.confirm}
      />
      <NoticeRegion notice={redemption.notice} />
    </>
  );
}
