import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useOutletContext, Outlet } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SessionProvider } from '@/lib/auth/session-provider';
import { useTransactionFilters, type TransactionFilterState } from '@/features/transactions/application/use-transaction-filters';

/** Renders the hook inside a real data router so URL updates go through React Router. */
function setup(initial: string) {
  let router!: ReturnType<typeof createMemoryRouter>;
  const wrapper = ({ children }: { children: ReactNode }) => {
    router ??= createMemoryRouter([{ path: '/transactions', element: <Outlet context={children} />, children: [{ index: true, element: <Child /> }] }], {
      initialEntries: [initial],
    });
    return (
      <QueryClientProvider client={new QueryClient()}>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </QueryClientProvider>
    );
  };
  return { wrapper, router: () => router };
}

function Child() {
  return <>{useOutletContext<ReactNode>()}</>;
}

describe('useTransactionFilters', () => {
  it('keeps both updates when two land before a re-render (debounced search + type click)', () => {
    const { wrapper, router } = setup('/transactions?month=2026-10&partner=PARTNER_1');
    const { result } = renderHook(() => useTransactionFilters(), { wrapper });
    const stale: TransactionFilterState = result.current;

    // Both setters come from the same render, as when the debounce fires and a click handler
    // from the previous render runs before React re-renders.
    act(() => {
      stale.setQ('super');
      stale.setType('EXPENSE');
    });

    const params = new URLSearchParams(router().state.location.search);
    expect(params.get('q')).toBe('super');
    expect(params.get('type')).toBe('EXPENSE');
    expect(params.get('month')).toBe('2026-10');
    expect(params.get('partner')).toBe('PARTNER_1');
    expect(result.current.filters).toMatchObject({ q: 'super', type: 'EXPENSE', partner: 'PARTNER_1' });
  });

  it('switching type still drops the category, and clear keeps month and partner', () => {
    const { wrapper, router } = setup('/transactions?month=2026-10&partner=PARTNER_1&category=c1&q=rent');
    const { result } = renderHook(() => useTransactionFilters(), { wrapper });
    act(() => result.current.setType('INCOME'));
    expect(new URLSearchParams(router().state.location.search).get('category')).toBeNull();
    act(() => result.current.clear());
    expect(router().state.location.search).toBe('?month=2026-10&partner=PARTNER_1');
  });
});
