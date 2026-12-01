/**
 * Application errors.
 *
 * Throw an `AppError` (or one of the helpers below) anywhere in a request
 * handler or service. The central error handler turns it into a consistent
 * JSON response:
 *
 *   { "error": { "code": "NOT_FOUND", "message": "Document not found" } }
 */
export class AppError extends Error {
  constructor(
    /** HTTP status code sent to the client. */
    public readonly statusCode: number,
    /** Stable, machine-readable error code clients can branch on. */
    public readonly code: string,
    message: string,
    /** Optional extra detail, such as validation issues. */
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "BAD_REQUEST", message, details);

export const unauthorized = (message = "Authentication required") =>
  new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message = "You do not have access to this resource") =>
  new AppError(403, "FORBIDDEN", message);

export const notFound = (message = "Resource not found") => new AppError(404, "NOT_FOUND", message);

export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
