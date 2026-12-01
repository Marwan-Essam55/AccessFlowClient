import { HttpErrorResponse } from '@angular/common/http';

/**
 * Extracts a human-readable error message from Angular HttpErrorResponse payloads.
 */
export function extractApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong while communicating with the server.'
): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Unable to reach AccessFlowAPI. Check that the backend is running and its HTTPS certificate is trusted.';
    }

    const body = error.error;
    if (typeof body === 'string' && body.trim().length > 0) {
      return body;
    }

    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;
      const directMessage = record['message'] ?? record['detail'] ?? record['title'];
      if (typeof directMessage === 'string' && directMessage.trim().length > 0) {
        return directMessage;
      }

      const errorsObj = record['errors'];
      if (errorsObj && typeof errorsObj === 'object') {
        const firstList = Object.values(errorsObj as Record<string, unknown>).find(
          (val) => Array.isArray(val) && val.length > 0
        );
        if (Array.isArray(firstList) && typeof firstList[0] === 'string') {
          return firstList[0];
        }
      }
    }

    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
