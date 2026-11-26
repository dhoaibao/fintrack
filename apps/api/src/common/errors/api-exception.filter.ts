import { STATUS_CODES } from 'node:http';
import type { ApiError, ApiErrorCode } from '@fintrack/shared';
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppError } from './app-error.js';
import { describeForLog } from './describe-for-log.js';

const CODE_BY_STATUS: Partial<Record<number, ApiErrorCode>> = {
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

interface ErrorResponse {
  status: number;
  body: ApiError;
}

function internalError(status: number): ErrorResponse {
  return {
    status,
    body: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
  };
}

function toResponse(exception: unknown): ErrorResponse {
  if (exception instanceof AppError) {
    const { status, code, message, details } = exception;
    if (status >= 500) {
      return internalError(status);
    }
    return {
      status,
      body: { code, message, ...(details && { details }) },
    };
  }
  if (!(exception instanceof HttpException)) {
    return internalError(HttpStatus.INTERNAL_SERVER_ERROR);
  }
  const status = exception.getStatus();
  if (status >= 500) {
    return internalError(status);
  }
  // Messages of the framework quote the request: the URL, a path parameter, a
  // header, or the body. They are replaced; use AppError for a tailored one.
  if (exception.cause instanceof SyntaxError) {
    return {
      status,
      body: { code: 'VALIDATION_FAILED', message: 'Malformed request body' },
    };
  }
  return {
    status,
    body: {
      code: CODE_BY_STATUS[status] ?? 'BAD_REQUEST',
      message: STATUS_CODES[status] ?? 'Request failed',
    },
  };
}

/** Gives every error response the shared `apiErrorSchema` shape. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const { status, body } = toResponse(exception);
    if (status >= 500) {
      this.logger.error(describeForLog(exception));
    }

    const { httpAdapter } = this.adapterHost;
    const response: unknown = host.switchToHttp().getResponse();
    if (httpAdapter.isHeadersSent(response)) {
      httpAdapter.end(response);
      return;
    }
    httpAdapter.reply(response, body, status);
  }
}
