/** An error from the API, or from not reaching it (status 0). `fields` holds per-input messages. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields: Record<string, string> = {},
    /** On a 429, how many seconds the server says to wait. */
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => string | null;
  /** Called when a logged-in request is refused with 401, so the app can send the person back to login. */
  onUnauthorized?: () => void;
}

export interface ApiClient {
  request<T = unknown>(method: string, path: string, body?: unknown): Promise<T>;
}

export function createApiClient({ baseUrl, getToken, onUnauthorized }: ApiClientOptions): ApiClient {
  return {
    async request<T>(method: string, path: string, body?: unknown): Promise<T> {
      const token = getToken();
      const headers: Record<string, string> = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;

      let response: Response;
      try {
        response = await fetch(`${baseUrl}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch {
        throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
      }

      if (response.status === 204) return undefined as T;
      const data = await response.json().catch(() => ({}));
      if (response.ok) return data as T;

      // A 401 on login means a wrong password, not an expired session, so only log out when we held a token.
      if (response.status === 401 && token) onUnauthorized?.();
      throw new ApiError(response.status, data.error ?? 'Something went wrong. Please try again.', data.fields, data.retryAfterSeconds);
    },
  };
}
