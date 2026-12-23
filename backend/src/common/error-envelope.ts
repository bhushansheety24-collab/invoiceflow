import { HttpException, HttpStatus } from '@nestjs/common';
// Use the package entry, not runtime/library: Next.js would bundle a second copy
// of that subpath and the instanceof checks below would never match.
import { Prisma } from '@prisma/client';

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

interface ErrorLogger {
  error(message: string, exception: unknown): void;
}

/** Maps any thrown value to the API error contract. Shared with the Next.js API route. */
export function toErrorResponse(
  exception: unknown,
  logger: ErrorLogger,
): { status: number; body: ApiErrorEnvelope } {
  let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred.';
  let details: unknown;

  if (exception instanceof HttpException) {
    status = exception.getStatus();
    const body = exception.getResponse();
    code = codeFromStatus(status);
    if (typeof body === 'string') {
      message = body;
    } else if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;
      message = typeof record.message === 'string' ? record.message : codeFromStatus(status);
      if (Array.isArray(record.message)) {
        message = 'Validation failed.';
        details = record.message;
      }
      if (typeof record.error === 'string' && !record.message) {
        message = record.error;
      }
    }
  } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002') {
      status = HttpStatus.CONFLICT;
      code = 'CONFLICT';
      message = 'A record with these unique values already exists.';
    } else if (exception.code === 'P2025') {
      status = HttpStatus.NOT_FOUND;
      code = 'NOT_FOUND';
      message = 'The requested record was not found.';
    } else if (exception.code === 'P2003') {
      status = HttpStatus.BAD_REQUEST;
      code = 'INVALID_REFERENCE';
      message = 'The operation references a record that does not exist.';
    } else {
      logger.error('Prisma error', exception);
      message = 'Database operation failed.';
    }
  } else if (exception instanceof Prisma.PrismaClientInitializationError) {
    logger.error('Database connection failed', exception);
    status = HttpStatus.SERVICE_UNAVAILABLE;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Could not connect to the database.';
  } else {
    logger.error('Unhandled error', exception);
  }

  return {
    status,
    body: {
      success: false,
      error: { code, message, ...(details === undefined ? {} : { details }) },
    },
  };
}

function codeFromStatus(status: number): string {
  const map: Record<number, string> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    422: 'UNPROCESSABLE_ENTITY',
  };
  return map[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED');
}
