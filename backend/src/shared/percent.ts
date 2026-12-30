const PERCENT_SCALE = 1000;
const PERCENT_DECIMALS_DIVISOR = 10;

/** Arredonda um percentual já calculado para as casas que a tela mostra, também sem `-0`. */
export function roundPercent(percent: number, decimals: 1 | 2): number {
  const scale = 10 ** decimals;
  const rounded = Math.round(percent * scale) / scale;
  return rounded === 0 ? 0 : rounded;
}

/**
 * `parte ÷ total × 100` com uma casa decimal, calculado em inteiros. Zero quando o total é zero ou
 * negativo (não há base), e nunca `-0`, para a tela não mostrar "−0%".
 */
export function percentWithOneDecimal(partCents: number, totalCents: number): number {
  if (totalCents <= 0) return 0;
  const percent = Math.round((partCents * PERCENT_SCALE) / totalCents) / PERCENT_DECIMALS_DIVISOR;
  return percent === 0 ? 0 : percent;
}
