import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const COMMAND = fileURLToPath(new URL('./check.ts', import.meta.url));

const GOOD = [
  'hôm nay: 2026-11-29',
  'ví: MoMo',
  'chi: Cà phê',
  '> cf 35k',
  '= 35k | Cà phê',
  '',
].join('\n');
const SUMMARY =
  'số câu 1, số khoản 1, đánh dấu x 0, giữ kín 0, chuyển tiền đã loại 0, cảnh báo 0, lỗi 0\n';

let home: string;
let elsewhere: string;

beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), 'fintrack-eval-home-'));
  elsewhere = mkdtempSync(join(tmpdir(), 'fintrack-eval-cwd-'));
  mkdirSync(join(home, 'fintrack-eval'));
  writeFileSync(join(home, 'fintrack-eval', 'inputs.txt'), GOOD);
});

afterAll(() => {
  rmSync(home, { recursive: true, force: true });
  rmSync(elsewhere, { recursive: true, force: true });
});

/** Runs the command as a user does, with a home folder of the test's own. */
function run(args: string[], env: Record<string, string> = {}) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [COMMAND, ...args],
    {
      cwd: elsewhere,
      env: { PATH: process.env.PATH, HOME: home, ...env },
      encoding: 'utf8',
    },
  );
  return { status, stdout, stderr };
}

function file(name: string, content: string | Buffer): string {
  const path = join(elsewhere, name);
  writeFileSync(path, content);
  return path;
}

const unread = (reason: string) => ({
  status: 2,
  stdout: '',
  stderr: `không đọc được file: ${reason}\n`,
});

describe('which file the command reads (AC-6)', () => {
  const ok = { status: 0, stdout: SUMMARY, stderr: '' };

  it('reads the one in the home folder without a path', () => {
    expect(run([])).toEqual(ok);
  });

  it('expands ~/ that the shell left as it is', () => {
    expect(run(['~/fintrack-eval/inputs.txt'])).toEqual(ok);
    expect(run(['--', '~/fintrack-eval/inputs.txt'])).toEqual(ok);
  });

  it('takes a relative path from where pnpm was called', () => {
    expect(run(['fintrack-eval/inputs.txt'], { INIT_CWD: home })).toEqual(ok);
  });

  it('takes a relative path from the working folder without pnpm', () => {
    file('here.txt', GOOD);

    expect(run(['here.txt'])).toEqual(ok);
  });

  it('says that a file is not there', () => {
    expect(run(['~/missing.txt'])).toEqual(unread('không tìm thấy'));
  });

  it('says that a folder is not a file', () => {
    expect(run([home])).toEqual(unread('không phải một file'));
  });

  // Root reads a file whatever its mode.
  it.skipIf(process.getuid?.() === 0)('says that it may not read', () => {
    const path = file('locked.txt', GOOD);
    chmodSync(path, 0o000);

    expect(run([path])).toEqual(unread('không có quyền đọc'));
  });

  it('reads no file over 1 MiB', () => {
    const path = file('large.txt', '#'.repeat(1024 * 1024 + 1));

    expect(run([path])).toEqual(unread('lớn hơn 1 MiB'));
  });

  it('reads no file that is not UTF-8', () => {
    const path = file('latin.txt', Buffer.from([0x3e, 0x20, 0xe9, 0x0a]));

    expect(run([path])).toEqual(unread('không phải văn bản UTF-8'));
  });

  it('takes one path only', () => {
    expect(run(['a.txt', 'b.txt'])).toEqual({
      status: 2,
      stdout: '',
      stderr: 'chỉ nhận một đường dẫn\n',
    });
  });

  it('ends with 1 when the file has an error', () => {
    const path = file('wrong.txt', GOOD.replace('| Cà phê', '| Cafe'));

    expect(run([path])).toMatchObject({
      status: 1,
      stdout: expect.stringMatching(
        /^dòng 5: danh mục: không có trong chi hoặc thu\n.*, lỗi 1\n$/,
      ),
      stderr: '',
    });
  });

  it('says how many issues it does not list', () => {
    const path = file('many.txt', `${GOOD}${'= 35k | Cafe\n'.repeat(60)}`);

    // 60 errors, and a warning: 61 labels for 1 piece.
    expect(run([path]).stdout).toContain('\nvà 11 vấn đề khác\n');
  });
});

describe('what the command prints (AC-7)', () => {
  it('never says what the file says', () => {
    const marker = 'ZZMARKERZZ';
    const path = file(
      'marked.txt',
      [
        `hôm nay: ${marker}`,
        `ví: ${marker}, ${marker}, ${marker}|a, ${marker.repeat(40)}`,
        `chi: ${marker} chi`,
        `thu: ${marker} chi`,
        `bỏ qua: ${marker}`,
        `${marker}: ${marker}`,
        `${marker}`,
        `= ${marker}`,
        `> ${marker}`,
        `= ${marker} | ${marker} | ${marker} x | ${marker}`,
        `> ${marker}`,
        `= 35k/${marker} | ${marker} chi`,
        `= x | ${marker}`,
        `= 1 | 2 | 3 | 4 | ${marker}`,
        `> ${marker.repeat(60)}`,
        `> ${marker}\u0000`,
        `> ${`${marker},`.repeat(21)}`,
        `chi: ${marker}`,
      ].join('\n'),
    );

    const { status, stdout, stderr } = run([path]);

    expect(status).toBe(1);
    expect(stdout).toContain('(cảnh báo)');
    expect(`${stdout}${stderr}`.toUpperCase()).not.toContain(marker);
  });

  it('says nothing of the path of a file that it cannot read', () => {
    expect(run(['~/ZZMARKERZZ']).stderr).not.toContain('ZZMARKERZZ');
  });
});
