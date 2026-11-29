/**
 * Reads the label file of the evaluation (ADR-025) and says what is wrong with
 * it. No message quotes the file, which holds what the user really typed.
 */
import {
  isoDateSchema,
  MAX_VND_AMOUNT,
  parseQuickAddInputSchema,
  splitQuickInput,
  type CategoryKind,
} from '@fintrack/shared';

/** The most issues that a report lists. */
export const MAX_LISTED = 50;

const MAX_INPUT = 500;
const MAX_ITEMS = 20;
const MAX_NAME = 100;
// Raw text is capped before it is normalized: NFC can take quadratic time on a
// long run of combining marks. Typed in NFD, a name is up to 3 times longer.
const MAX_RAW_NAME = 3 * MAX_NAME;
const MAX_AMOUNT_TEXT = 30;
const HELD_OUT_EVERY = 4;
const BYTE_ORDER_MARK = 0xfeff;

type Field =
  | 'đầu file'
  | 'dòng'
  | 'câu'
  | 'số tiền'
  | 'phần chia'
  | 'danh mục'
  | 'ví'
  | 'ngày';

export interface Issue {
  line: number;
  field: Field;
  reason: string;
  warning: boolean;
}

export interface LabelReport {
  /** At most `MAX_LISTED`, errors before warnings, in the order of the lines. */
  issues: Issue[];
  errors: number;
  warnings: number;
  entries: number;
  /** The labels that are transactions. */
  items: number;
  /** The labels written as `x`. */
  notTransactions: number;
  heldOut: number;
  /** The transfers that the user did not write down. */
  leftOut: number;
}

const HEADER_KEYS = ['hôm nay', 'ví', 'chi', 'thu', 'bỏ qua'] as const;
type HeaderKey = (typeof HEADER_KEYS)[number];
const REQUIRED: readonly HeaderKey[] = ['hôm nay', 'ví', 'chi'];

/** How names compare: ignoring case and Unicode form. */
const fold = (text: string) => text.normalize('NFC').toLowerCase();

interface Header {
  seen: Set<HeaderKey>;
  wallets: Set<string>;
  categories: Record<CategoryKind, Set<string>>;
  leftOut: number;
}

interface Entry {
  line: number;
  /** How many pieces the app splits the input into; null for a bad input. */
  pieces: number | null;
  labels: number;
}

export function checkLabelFile(text: string): LabelReport {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const counts = {
    errors: 0,
    warnings: 0,
    entries: 0,
    items: 0,
    notTransactions: 0,
  };
  const header: Header = {
    seen: new Set(),
    wallets: new Set(),
    categories: { expense: new Set(), income: new Set() },
    leftOut: 0,
  };
  const inputs = new Map<string, number>();
  let entry: Entry | null = null;

  function report(line: number, field: Field, reason: string, warning = false) {
    counts[warning ? 'warnings' : 'errors'] += 1;
    const list = warning ? warnings : errors;
    if (list.length < MAX_LISTED) {
      list.push({ line, field, reason, warning });
    }
  }

  function readNames(line: number, field: Field, value: string) {
    const names = new Set<string>();
    for (const raw of value.split(',')) {
      const name = raw.trim();
      if (name === '') {
        report(line, field, 'có tên để trống');
      } else if (name.includes('|')) {
        report(line, field, 'tên không được có dấu |');
      } else if (
        name.length > MAX_RAW_NAME ||
        name.normalize('NFC').length > MAX_NAME
      ) {
        report(line, field, `tên dài hơn ${MAX_NAME} ký tự`);
      } else if (names.has(fold(name))) {
        report(line, field, 'có tên bị lặp');
      } else {
        names.add(fold(name));
      }
    }
    return names;
  }

  function readHeader(line: number, content: string) {
    const colon = content.indexOf(':');
    const rawKey = colon < 0 ? '' : content.slice(0, colon).trim();
    const key = HEADER_KEYS.find(
      (each) => rawKey.length <= MAX_RAW_NAME && fold(rawKey) === each,
    );
    if (!key) {
      report(line, 'dòng', 'không nhận ra dòng này');
      return;
    }
    if (counts.entries > 0) {
      report(line, 'đầu file', `dòng ${key}: phải đứng trước câu đầu tiên`);
      return;
    }
    if (header.seen.has(key)) {
      report(line, 'đầu file', `lặp dòng ${key}:`);
      return;
    }
    header.seen.add(key);
    const value = content.slice(colon + 1).trim();
    if (key === 'hôm nay') {
      if (!isDate(value)) {
        report(line, 'đầu file', 'hôm nay: phải là ngày YYYY-MM-DD');
      }
    } else if (key === 'bỏ qua') {
      if (/^\d{1,6}$/.test(value)) header.leftOut = Number(value);
      else report(line, 'đầu file', 'bỏ qua: phải là số câu, từ 0');
    } else if (key === 'ví') {
      header.wallets = readNames(line, 'ví', value);
    } else {
      const kind = key === 'chi' ? 'expense' : 'income';
      header.categories[kind] = readNames(line, 'danh mục', value);
    }
  }

  function checkRequired() {
    for (const key of REQUIRED) {
      if (!header.seen.has(key)) {
        report(1, 'đầu file', `thiếu dòng ${key}:`);
      }
    }
  }

  function startEntry(line: number, input: string) {
    closeEntry();
    if (counts.entries === 0) checkRequired();
    counts.entries += 1;
    entry = { line, pieces: checkInput(line, input), labels: 0 };
  }

  /** The number of pieces of a good input, or null. */
  function checkInput(line: number, input: string): number | null {
    if (input === '') {
      report(line, 'câu', 'câu trống');
      return null;
    }
    // Before anything reads it through: the app refuses it by this length.
    if (input.length > MAX_INPUT) {
      report(line, 'câu', `dài hơn ${MAX_INPUT} ký tự`);
      return null;
    }
    const pieces = splitQuickInput(input).length;
    if (!parseQuickAddInputSchema.safeParse({ text: input }).success) {
      report(
        line,
        'câu',
        pieces === 0
          ? 'không có khoản nào'
          : pieces > MAX_ITEMS
            ? `nhiều hơn ${MAX_ITEMS} khoản`
            : 'có ký tự không lưu được',
      );
      return null;
    }
    const key = fold(input);
    const first = inputs.get(key);
    if (first === undefined) inputs.set(key, line);
    else report(line, 'câu', `trùng với câu ở dòng ${first}`, true);
    return pieces;
  }

  function closeEntry() {
    if (!entry) return;
    const { line, pieces, labels } = entry;
    if (labels === 0) {
      report(line, 'câu', 'chưa có dòng = nào');
    } else if (pieces !== null && labels !== pieces) {
      report(
        line,
        'câu',
        `${labels} dòng = cho ${pieces} phần, sẽ tính sai số khoản`,
        true,
      );
    }
    entry = null;
  }

  function readLabel(line: number, content: string) {
    if (!entry) {
      report(line, 'dòng', 'dòng = phải đứng sau một dòng >');
      return;
    }
    entry.labels += 1;
    // One more than the most a label has, which shows that there are too many.
    const fields = content.split('|', 5).map((field) => field.trim());
    if (fields[0]!.toLowerCase() === 'x') {
      counts.notTransactions += 1;
      if (fields.length > 1) report(line, 'dòng', 'x phải đứng một mình');
      return;
    }
    counts.items += 1;
    if (fields.length > 4) {
      report(line, 'dòng', 'nhiều hơn 4 mục');
      return;
    }
    const [amount = '', category = '', wallet = '', date = ''] = fields;
    const isSplit = checkAmount(line, amount);
    const kind = checkCategory(line, category);
    if (isSplit && kind === 'income') {
      report(line, 'phần chia', 'chỉ khoản chi mới chia được');
    }
    checkWallet(line, wallet);
    checkDate(line, date);
  }

  /** Whether the amount is written with a split. */
  function checkAmount(line: number, text: string): boolean {
    if (text === '') {
      report(line, 'số tiền', 'còn thiếu');
      return false;
    }
    const slash = text.indexOf('/');
    const total = readAmount(slash < 0 ? text : text.slice(0, slash).trimEnd());
    if (total === null) {
      report(line, 'số tiền', 'không đúng cách ghi, hoặc quá lớn');
    }
    if (slash < 0) return false;
    const people = text.slice(slash + 1).trimStart();
    const count = /^\d{1,3}$/.test(people) ? Number(people) : 0;
    if (count < 2 || count > 100) {
      report(line, 'phần chia', 'số người phải từ 2 đến 100');
    } else if (total !== null && total / BigInt(count) < 1n) {
      report(line, 'phần chia', 'phần của mỗi người bằng 0');
    }
    return true;
  }

  /** The kind of the category, or null when it names none. */
  function checkCategory(line: number, text: string): CategoryKind | null {
    if (text === '') {
      report(line, 'danh mục', 'còn thiếu');
      return null;
    }
    // Without the list, the missing header line has been reported.
    if (!header.seen.has('chi')) return null;
    if (text.length > MAX_RAW_NAME) {
      report(line, 'danh mục', 'không có trong chi hoặc thu');
      return null;
    }
    const kindsOf = (name: string) =>
      (['expense', 'income'] as const).filter((kind) =>
        header.categories[kind].has(name),
      );
    const name = fold(text);
    const found = kindsOf(name);
    if (found.length === 1) return found[0]!;
    if (found.length === 2) {
      report(
        line,
        'danh mục',
        'có ở cả chi và thu: ghi -Tên (chi) hoặc +Tên (thu)',
      );
      return null;
    }
    const prefixed = { '-': 'expense', '+': 'income' } as const;
    const kind = prefixed[name[0] as keyof typeof prefixed];
    if (kind && header.categories[kind].has(name.slice(1).trimStart())) {
      return kind;
    }
    report(line, 'danh mục', 'không có trong chi hoặc thu');
    return null;
  }

  function checkWallet(line: number, text: string) {
    // Empty is the first wallet of the list.
    if (text === '' || !header.seen.has('ví')) return;
    if (text.length > MAX_RAW_NAME || !header.wallets.has(fold(text))) {
      report(line, 'ví', 'không có trong dòng ví:');
    }
  }

  function checkDate(line: number, text: string) {
    // Empty is the date of the header, and -N is N days before it.
    if (text === '' || /^-[1-9]\d{0,3}$/.test(text) || isDate(text)) return;
    report(line, 'ngày', 'phải là -N hoặc ngày YYYY-MM-DD');
  }

  let number = 0;
  const body = text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text;
  for (const raw of body.split(/\r\n|\r|\n/)) {
    number += 1;
    const line = raw.replaceAll('\t', ' ').trim();
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('>')) startEntry(number, line.slice(1).trim());
    else if (line.startsWith('=')) readLabel(number, line.slice(1).trim());
    else readHeader(number, line);
  }
  closeEntry();
  if (counts.entries === 0) checkRequired();

  // Errors first, so that warnings never push one off the list.
  const issues = [...errors, ...warnings]
    .slice(0, MAX_LISTED)
    .sort((a, b) => a.line - b.line);
  return {
    ...counts,
    issues,
    heldOut: Math.floor(counts.entries / HELD_OUT_EVERY),
    leftOut: header.leftOut,
  };
}

function isDate(text: string): boolean {
  return (
    text.length === 10 &&
    !text.startsWith('0000') &&
    isoDateSchema.safeParse(text).success
  );
}

/**
 * A whole number of đồng: digits with an optional k or tr, or digits grouped by
 * dots without a unit. Not `parseVnMoney`, which is part of what is evaluated.
 */
function readAmount(text: string): bigint | null {
  if (text.length > MAX_AMOUNT_TEXT) return null;
  const match = /^(?:([1-9]\d*)(k|tr)?|([1-9]\d{0,2}(?:\.\d{3})+))$/i.exec(
    text,
  );
  if (!match) return null;
  const [, digits, unit, grouped] = match;
  const scale = !unit ? 1n : unit.toLowerCase() === 'k' ? 1000n : 1_000_000n;
  const amount = BigInt(digits ?? grouped!.replaceAll('.', '')) * scale;
  return amount <= MAX_VND_AMOUNT ? amount : null;
}
