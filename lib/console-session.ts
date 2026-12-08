import { ApiRequestError, request } from '@/lib/api';
import type { TenantOnboarding, TenantRole } from '@/lib/tenant-users-api';

export type ConsoleUser =
  | { isAdmin: true }
  | {
      isAdmin: false;
      tenantId: number;
      tenantUserId: string;
      role: TenantRole;
    };

export type ConsoleSessionResponse =
  { data: ConsoleUser; refreshToken: boolean } | { data: null; onboarding: TenantOnboarding };

export async function loadConsoleSession(token: string, signal: AbortSignal) {
  const config = { headers: { Authorization: `Bearer ${token}` }, signal };
  try {
    // Returning members need only signed-token and current DB membership checks.
    // Bootstrap can synchronize Clerk metadata and is reserved for onboarding
    // or stale claims, rather than blocking every login on those network calls.
    const { data } = await request<{ data: ConsoleUser }>('/auth/session', config);
    return { data, refreshToken: false } satisfies ConsoleSessionResponse;
  } catch (error) {
    if (signal.aborted || !(error instanceof ApiRequestError) || error.status !== 403) throw error;
  }
  return request<ConsoleSessionResponse>('/auth/session', { ...config, method: 'POST' });
}
