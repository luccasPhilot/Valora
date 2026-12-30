import { type PointerEvent, useState } from 'react';

function isTouch({ pointerType }: PointerEvent): boolean {
  return pointerType === 'touch';
}

/**
 * A fatia em destaque, a mesma no anel e na legenda. Com o mouse basta passar por cima; no toque, que
 * não tem "passar por cima", um toque destaca e outro na mesma fatia desfaz.
 */
export function useSliceHighlight() {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  return {
    highlightedId,
    clear: () => setHighlightedId(null),
    /** Para o anel e para a legenda: tirar o mouse de cima desfaz o destaque. */
    areaProps: {
      onPointerLeave: (event: PointerEvent) => {
        if (!isTouch(event)) setHighlightedId(null);
      },
    },
    /** Para cada fatia e cada linha da legenda. */
    slicePropsOf: (id: string) => ({
      onPointerEnter: (event: PointerEvent) => {
        if (!isTouch(event)) setHighlightedId(id);
      },
      onPointerUp: (event: PointerEvent) => {
        if (isTouch(event)) setHighlightedId((current) => (current === id ? null : id));
      },
    }),
  };
}

export type SliceHighlight = ReturnType<typeof useSliceHighlight>;
