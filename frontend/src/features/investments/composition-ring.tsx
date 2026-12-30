import { cn } from 'cn';
import { type RefObject, useEffect, useRef, useState } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';
import { formatPercent } from '@/lib/format';

import { type CompositionSlice, ringStrokes } from './composition';
import type { SliceHighlight } from './use-slice-highlight';

const FULL_PERCENT = 100;
// Com este raio a volta mede 100, então o traço de cada fatia mede o percentual dela.
const RING_RADIUS = FULL_PERCENT / (2 * Math.PI);
const RING_THICKNESS = 6.5;
const HIGHLIGHTED_THICKNESS = 8;
// A caixa encosta no anel em repouso; a fatia em destaque cresce para fora dela (`overflow-visible`).
const RING_BOX = 2 * RING_RADIUS + RING_THICKNESS;
const RING_CENTER = RING_BOX / 2;
/** Metade do anel na tela: antes disso a animação passaria sem ninguém ver. */
const VISIBLE_SHARE = 0.5;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/**
 * As fatias se abrem e se acomodam em 300 ms; o destaque, que responde ao mouse, em 200 ms. A curva é a
 * `ease-out` do CSS: a do Tailwind faz metade da volta em 60 ms, e o anel parece surgir pronto.
 */
const SLICE_CLASSES =
  'transition-[stroke-dasharray,stroke-dashoffset,stroke,stroke-width,opacity] [transition-duration:300ms,300ms,300ms,200ms,200ms] [transition-timing-function:ease-out] motion-reduce:transition-none';

/** Verdadeiro desde a primeira vez que o elemento aparece na tela. */
function useHasAppeared(elementRef: RefObject<Element | null>): boolean {
  // Sem IntersectionObserver (testes), o gráfico já nasce aberto.
  const [hasAppeared, setHasAppeared] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const element = elementRef.current;
    if (!element || hasAppeared) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setHasAppeared(true);
      },
      { threshold: VISIBLE_SHARE },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [elementRef, hasAppeared]);
  return hasAppeared;
}

/** O nome e a parte da fatia em destaque, no meio do anel. A legenda já diz o mesmo para leitor de tela. */
function RingCenter({ slice }: { slice: CompositionSlice }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex animate-in flex-col items-center justify-center duration-200 fade-in zoom-in-95 motion-reduce:animate-none"
    >
      <span className="font-display text-2xl leading-tight font-bold tabular-nums">
        {formatPercent(slice.percent / FULL_PERCENT)}
      </span>
      <span className="line-clamp-2 max-w-3/5 text-center text-xs text-muted-foreground">
        {slice.label}
      </span>
    </div>
  );
}

interface CompositionRingProps {
  /** Para leitor de tela: "Composição por tipo: Renda fixa 75%, Fundos 25%". */
  label: string;
  slices: readonly CompositionSlice[];
  /** Quantos arcos manter no anel: o maior número de fatias entre os gráficos que se alternam. */
  arcCount: number;
  highlight: SliceHighlight;
  className?: string;
}

/**
 * Gráfico circular do Design System: começa no alto e segue no sentido do relógio, da maior fatia para
 * a menor. As fatias se abrem quando o anel aparece na tela e, na troca de gráfico, deslizam da divisão
 * antiga para a nova.
 */
export function CompositionRing({
  label,
  slices,
  arcCount,
  highlight,
  className,
}: CompositionRingProps) {
  const ringRef = useRef<HTMLDivElement>(null);
  const hasAppeared = useHasAppeared(ringRef);
  const isStill = useMediaQuery(REDUCED_MOTION_QUERY);
  const highlighted = slices.find(({ id }) => id === highlight.highlightedId);
  return (
    <div ref={ringRef} className={cn('relative aspect-square', className)} {...highlight.areaProps}>
      <svg
        viewBox={`0 0 ${String(RING_BOX)} ${String(RING_BOX)}`}
        role="img"
        aria-label={label}
        className="size-full -rotate-90 overflow-visible"
      >
        {ringStrokes(slices, { arcCount, isOpen: hasAppeared || isStill }).map((stroke, index) => (
          <circle
            // Pela posição, e não pela fatia: é o mesmo arco que desliza de um gráfico para o outro.
            key={index}
            cx={RING_CENTER}
            cy={RING_CENTER}
            r={RING_RADIUS}
            fill="none"
            stroke={stroke.color}
            strokeWidth={
              highlighted && highlighted.id === stroke.id ? HIGHLIGHTED_THICKNESS : RING_THICKNESS
            }
            strokeDasharray={`${String(stroke.length)} ${String(FULL_PERCENT)}`}
            // Uma volta à frente, para nunca ser negativo: o Safari anima mal os negativos (WebKit 249307).
            strokeDashoffset={FULL_PERCENT + stroke.length - stroke.start}
            className={cn(
              SLICE_CLASSES,
              highlighted && highlighted.id !== stroke.id && 'opacity-35',
            )}
            {...(stroke.id === null ? {} : highlight.slicePropsOf(stroke.id))}
          />
        ))}
      </svg>
      {highlighted ? <RingCenter slice={highlighted} /> : null}
    </div>
  );
}
