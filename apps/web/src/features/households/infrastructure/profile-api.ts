import {
  currentUserResponseSchema,
  type CurrentUserResponse,
  type UpdateLocaleInput,
  type UpdateProfileInput,
} from '@tandem/shared';
import { api } from '@/lib/api';

/** PATCH /auth/me — the signed-in user's own profile (Settings & Household). */
export function updateProfile(input: UpdateProfileInput): Promise<CurrentUserResponse> {
  return api.patch('/auth/me', input, { schema: currentUserResponseSchema });
}

/** PUT /auth/me/locale — the caller's own language (P7). */
export function updateLocale(input: UpdateLocaleInput): Promise<CurrentUserResponse> {
  return api.put('/auth/me/locale', input, { schema: currentUserResponseSchema });
}
