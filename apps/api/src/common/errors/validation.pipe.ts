import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common';
import { AppError } from './app-error.js';

type Issue = Parameters<
  NonNullable<
    NonNullable<
      ConstructorParameters<typeof StandardSchemaValidationPipe>[0]
    >['exceptionFactory']
  >
>[0][number];

function toDetail(issue: Issue) {
  return {
    path: (issue.path ?? []).map((segment) => {
      const key = typeof segment === 'object' ? segment.key : segment;
      return typeof key === 'number' ? key : String(key);
    }),
    // Zod's message for this issue quotes the keys that the client sent.
    message:
      'code' in issue && issue.code === 'unrecognized_keys'
        ? 'Unrecognized key'
        : issue.message,
  };
}

/** Validates every parameter that declares a `schema`. */
export function createValidationPipe() {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new AppError(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Request validation failed',
        issues.map(toDetail),
      ),
  });
}
