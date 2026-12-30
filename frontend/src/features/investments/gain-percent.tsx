import { formatSignedPercent } from '@/lib/format';

const FULL_PERCENT = 100;

function toneOf(percent: number): string {
  if (percent > 0) return 'text-positive';
  if (percent < 0) return 'text-destructive';
  return 'text-foreground';
}

/** Quanto rendeu sobre o aplicado: ganho em verde, perda em vermelho, sempre com o sinal. */
export function GainPercent({ percent }: { percent: number }) {
  return <span className={toneOf(percent)}>{formatSignedPercent(percent / FULL_PERCENT)}</span>;
}
