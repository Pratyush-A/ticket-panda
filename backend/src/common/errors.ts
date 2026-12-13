/** An error that carries the HTTP status and message the client should see. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
    /** For 429 answers: how long the person should wait. */
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
