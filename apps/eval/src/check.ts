/**
 * `pnpm eval:check [path]`: checks the label file of the evaluation (ADR-025).
 * It only reads that file, and it prints nothing that the file says.
 */
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { checkLabelFile, type LabelReport } from './label-file.ts';

const DEFAULT_PATH = join('~', 'fintrack-eval', 'inputs.txt');
const MAX_BYTES = 1024 * 1024;

const WITH_ERRORS = 1;
const UNREAD = 2;

/** The path as the user meant it, from where they typed the command. */
function locate(path: string): string {
  if (path === '~' || path.startsWith('~/')) {
    return join(homedir(), path.slice(1));
  }
  // pnpm runs a script at the root, and says here where it was called.
  return resolve(process.env.INIT_CWD ?? process.cwd(), path);
}

class Unread extends Error {}

function read(path: string): string {
  let bytes: Buffer;
  try {
    const stats = statSync(path);
    // Not a pipe or a device, which could never end.
    if (!stats.isFile()) throw new Unread('không phải một file');
    if (stats.size > MAX_BYTES) throw new Unread('lớn hơn 1 MiB');
    bytes = readFileSync(path);
  } catch (cause) {
    if (cause instanceof Unread) throw cause;
    const code = (cause as NodeJS.ErrnoException).code;
    throw new Unread(
      code === 'ENOENT'
        ? 'không tìm thấy'
        : code === 'EACCES' || code === 'EPERM'
          ? 'không có quyền đọc'
          : 'lỗi khi đọc',
    );
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Unread('không phải văn bản UTF-8');
  }
}

function describe(report: LabelReport): string[] {
  const listed = report.issues.map(
    ({ line, field, reason, warning }) =>
      `dòng ${line}: ${field}: ${reason}${warning ? ' (cảnh báo)' : ''}`,
  );
  const rest = report.errors + report.warnings - listed.length;
  return [
    ...listed,
    ...(rest > 0 ? [`và ${rest} vấn đề khác`] : []),
    [
      `số câu ${report.entries}`,
      `số khoản ${report.items}`,
      `đánh dấu x ${report.notTransactions}`,
      `giữ kín ${report.heldOut}`,
      `chuyển tiền đã loại ${report.leftOut}`,
      `cảnh báo ${report.warnings}`,
      `lỗi ${report.errors}`,
    ].join(', '),
  ];
}

/** The exit code. */
function main(args: string[]): number {
  // pnpm can pass on the "--" that was typed before the path.
  const [path = DEFAULT_PATH, ...others] = args.filter((arg) => arg !== '--');
  if (others.length > 0) {
    console.error('chỉ nhận một đường dẫn');
    return UNREAD;
  }
  try {
    const report = checkLabelFile(read(locate(path)));
    console.log(describe(report).join('\n'));
    return report.errors > 0 ? WITH_ERRORS : 0;
  } catch (cause) {
    // Never the error itself: its message or its stack could quote the file.
    console.error(
      cause instanceof Unread
        ? `không đọc được file: ${cause.message}`
        : 'không kiểm tra được file: lỗi không mong đợi',
    );
    return UNREAD;
  }
}

// Not `process.exit`, which can cut off output that is still being written.
process.exitCode = main(process.argv.slice(2));
