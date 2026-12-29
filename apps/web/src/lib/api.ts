import { supabaseAnonKey, supabaseUrl, type Client } from './supabase.ts';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** POST /api/<path> as the signed-in user. Throws ApiError with the server's message. */
export async function apiPost<T = unknown>(
  client: Client,
  path: string,
  body?: unknown,
): Promise<T> {
  const { data } = await client.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/api/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? ''}`,
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError('offline', 'Could not reach the server.');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(json.error ?? 'error', json.message ?? 'Something went wrong.');
  return json as T;
}
