import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { setTestLanguage } from '@/test/i18n';

describe('dialog and sheet close buttons (QA FOR-125)', () => {
  it('announce "Cerrar" in Spanish and "Close" in English', async () => {
    const { unmount } = render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Body</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    unmount();

    await setTestLanguage('es');
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Título</SheetTitle>
          <SheetDescription>Cuerpo</SheetDescription>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
  });
});

describe('autofocus on open (PO #73)', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubPointer(coarse: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: coarse && query === '(pointer: coarse)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    }));
  }

  it('focuses the first field on a fine pointer', async () => {
    stubPointer(false);
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Body</DialogDescription>
          <input aria-label="Amount" />
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(screen.getByLabelText('Amount')).toHaveFocus());
  });

  it('keeps focus on the dialog and sheet themselves on touch, so the keyboard stays closed', async () => {
    stubPointer(true);
    const { unmount } = render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Body</DialogDescription>
          <input aria-label="Amount" />
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    expect(screen.getByLabelText('Amount')).not.toHaveFocus();
    unmount();

    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Budget</SheetTitle>
          <SheetDescription>Body</SheetDescription>
          <input aria-label="Budget amount" />
        </SheetContent>
      </Sheet>,
    );
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    expect(screen.getByLabelText('Budget amount')).not.toHaveFocus();
  });
});
