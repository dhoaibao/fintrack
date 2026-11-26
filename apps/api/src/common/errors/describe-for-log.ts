const MAX_CAUSE_DEPTH = 5;

function describeOne(error: Error): string {
  const { code } = error as { code?: unknown };
  const header =
    typeof code === 'string' ? `${error.name} [${code}]` : error.name;

  // The stack starts with the message. Cut it off by position, because a
  // multi-line message can contain lines that look like stack frames. If the
  // message cannot be located, drop the whole stack.
  const stack = error.stack ?? '';
  const start = stack.indexOf(error.message);
  if (start === -1) {
    return header;
  }
  const frames = stack
    .slice(start + error.message.length)
    .split('\n')
    .filter((line) => /^\s+at /.test(line));
  return [header, ...frames].join('\n');
}

/**
 * Describes a server error without its message. Messages can carry money
 * amounts or user input: a failed query quotes its parameters.
 */
export function describeForLog(thrown: unknown): string {
  const parts: string[] = [];
  let current = thrown;
  while (current instanceof Error && parts.length < MAX_CAUSE_DEPTH) {
    parts.push(describeOne(current));
    current = current.cause;
  }
  return parts.length > 0
    ? parts.join('\nCaused by: ')
    : `Non-error value thrown: ${typeof thrown}`;
}
