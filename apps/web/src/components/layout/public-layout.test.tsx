import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY } from '@/lib/i18n';
import { tokenStorage } from '@/lib/auth/token-storage';
import { currentHousehold, currentUser, sessionResponse } from '@/test/fixtures';
import { setTestLanguage } from '@/test/i18n';
import { jsonResponse, mockApi, renderRoute } from '@/test/render';

const anonymous = () => jsonResponse({ statusCode: 401, message: 'Unauthorized' }, 401);

describe('Language on the public pages (P7-005, P7-007)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStorage.clear();
  });

  it('shows Spanish, then switches to English without a reload and remembers it', async () => {
    await setTestLanguage('es');
    mockApi({ 'POST /api/auth/refresh': anonymous });
    renderRoute('/sign-in');
    expect(await screen.findByRole('heading', { name: 'Te damos la bienvenida a Tandem' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');

    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back to Tandem' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('validates forms in Spanish (PO #63)', async () => {
    await setTestLanguage('es');
    mockApi({ 'POST /api/auth/refresh': anonymous });
    renderRoute('/sign-in');
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByText('Ingresá un email válido.')).toBeInTheDocument();
    expect(screen.getByText('Ingresá tu contraseña.')).toBeInTheDocument();
  });

  it('after sign-in the account language wins and is saved for next time (PO #60)', async () => {
    mockApi({
      'POST /api/auth/refresh': anonymous,
      'POST /api/auth/login': () =>
        jsonResponse(sessionResponse({ user: { ...currentUser().user, locale: 'ES' } })),
      'GET /api/households/me': () => jsonResponse(currentHousehold()),
    });
    renderRoute('/sign-in?redirect=%2Fsettings');
    await userEvent.type(await screen.findByLabelText('Household Email'), 'alex@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign In to Household' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Configuración y hogar' })).toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es'));
  });
});
