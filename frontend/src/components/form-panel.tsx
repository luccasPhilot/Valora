import { type ReactNode, useRef } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/use-media-query';

// Faixas do Design System: celular < 768 (painel de baixo), tablet < 1024 (painel lateral), computador (Dialog).
const PHONE_QUERY = '(max-width: 767px)';
const TABLET_QUERY = '(max-width: 1023px)';

interface FormPanelProps {
  open: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  description?: string;
  /** Seletor CSS do campo que recebe o foco ao abrir; sem ele vale o padrão do Radix (primeiro item). */
  focusOnOpenSelector?: string;
  /** Ao abrir, o foco vai para o próprio painel: no iOS, um `<select>` focado abre o seletor sozinho. */
  shouldFocusPanelOnOpen?: boolean;
  /** Ao fechar, o foco volta para quem abriu: o painel abre por estado e o Radix, que não o conhece, deixaria o foco no body. */
  shouldReturnFocusOnClose?: boolean;
  children: ReactNode;
}

function focusFieldOnOpen(selector: string | undefined) {
  if (!selector) return undefined;
  return (event: Event) => {
    const field = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(selector);
    if (!field) return;
    event.preventDefault();
    field.focus();
  };
}

function focusPanelOnOpen(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus();
}

/** Formulário em painel: `Sheet` de baixo no celular, `Sheet` lateral no tablet, `Dialog` no computador. */
export function FormPanel({
  open,
  onOpenChange,
  title,
  description,
  focusOnOpenSelector,
  shouldFocusPanelOnOpen = false,
  shouldReturnFocusOnClose = false,
  children,
}: FormPanelProps) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isTablet = useMediaQuery(TABLET_QUERY);
  const openerRef = useRef<Element | null>(null);
  const focusOnOpen = shouldFocusPanelOnOpen
    ? focusPanelOnOpen
    : focusFieldOnOpen(focusOnOpenSelector);

  function handleOpenAutoFocus(event: Event) {
    // O foco ainda está em quem abriu o painel; só depois deste evento ele entra no painel.
    openerRef.current = document.activeElement;
    focusOnOpen?.(event);
  }

  function handleCloseAutoFocus(event: Event) {
    if (!shouldReturnFocusOnClose || !(openerRef.current instanceof HTMLElement)) return;
    event.preventDefault();
    openerRef.current.focus({ preventScroll: true });
  }

  if (!isTablet) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          onOpenAutoFocus={handleOpenAutoFocus}
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        side={isPhone ? 'bottom' : 'right'}
        className={
          isPhone
            ? 'max-h-[92dvh] overflow-y-auto rounded-t-xl pb-[env(safe-area-inset-bottom)]'
            : 'w-full overflow-y-auto sm:max-w-md'
        }
      >
        <SheetHeader className="pr-14">
          <SheetTitle className="font-display text-xl">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="px-4 pb-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
