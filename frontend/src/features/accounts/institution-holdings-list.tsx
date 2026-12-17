import { CreditCard, Landmark, type LucideIcon, TrendingUp } from 'lucide-react';
import { useState } from 'react';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

import type { Holding, HoldingKind } from './institution-holdings';

const ICONS: Readonly<Record<HoldingKind, LucideIcon>> = {
  accounts: Landmark,
  cards: CreditCard,
  investments: TrendingUp,
};

interface HoldingItemProps {
  holding: Holding;
}

/**
 * O tooltip abre com o mouse, o foco e também com o toque (o Radix sozinho ignora o toque):
 * nada depende de hover. O `after` estica a área de toque sem mudar o tamanho da linha.
 */
function HoldingItem({ holding }: HoldingItemProps) {
  const [isOpen, setIsOpen] = useState(false);
  const Icon = ICONS[holding.kind];
  return (
    <li>
      <Tooltip open={isOpen} onOpenChange={setIsOpen}>
        <TooltipTrigger asChild>
          <button
            type="button"
            // O Radix fecha o tooltip no pointerdown e no click; o preventDefault deixa o toque alternar.
            onPointerDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault();
              setIsOpen((wasOpen) => !wasOpen);
            }}
            className="relative inline-flex items-center gap-1.5 rounded-sm outline-none after:absolute after:-inset-x-1.5 after:-inset-y-3 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon className="size-4" aria-hidden="true" />
            <span aria-hidden="true" className="font-medium text-foreground tabular-nums">
              {holding.count}
            </span>
            <span className="sr-only">{holding.label}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} aria-hidden="true">
          {holding.label}
        </TooltipContent>
      </Tooltip>
    </li>
  );
}

interface InstitutionHoldingsListProps {
  holdings: readonly Holding[];
}

/** Ícone e número de cada tipo; o tooltip e o leitor de tela dizem o que o número conta. */
export function InstitutionHoldingsList({ holdings }: InstitutionHoldingsListProps) {
  if (holdings.length === 0) return null;
  return (
    <TooltipProvider>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {holdings.map((holding) => (
          <HoldingItem key={holding.kind} holding={holding} />
        ))}
      </ul>
    </TooltipProvider>
  );
}
