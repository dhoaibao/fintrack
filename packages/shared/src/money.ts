/**
 * Largest amount accepted anywhere: 15 digits, below both the PostgreSQL
 * bigint maximum and Number.MAX_SAFE_INTEGER.
 */
export const MAX_VND_AMOUNT = 999_999_999_999_999n;

const MAX_INPUT_LENGTH = 32;

// How many digits each unit shifts by, which is also how many digits may
// follow it: "2tr5" and "2,5tr" both fill the six places of a million.
const UNIT_DIGITS: Record<string, number> = {
  k: 3,
  tr: 6,
  củ: 6,
  lít: 5,
  xị: 5,
};
const UNIT = `(${Object.keys(UNIT_DIGITS).join('|')})`;

const DECIMAL_WITH_UNIT = new RegExp(`^(0|[1-9]\\d*)([,.])(\\d+)\\s*${UNIT}$`);
const WHOLE_WITH_UNIT = new RegExp(`^([1-9]\\d*)\\s*${UNIT}(?:\\s*(\\d+))?$`);
const DOT_GROUPED = /^[1-9]\d{0,2}(?:\.\d{3})+$/;
// Below 1000 a bare number is too likely to be missing its unit.
const BARE = /^[1-9]\d{3,}$/;
const CURRENCY_SUFFIX = /\s*[đ₫]$/;

/**
 * Reads a string holding only an amount, such as "35k", "2tr5", or "150.000",
 * into đồng. Returns null when the text cannot be read as a positive amount.
 */
export function parseVnMoney(text: string): bigint | null {
  return readWith(text, toDigits);
}

// The English syntax (ADR-091). "m" only right after its number, since "2 m" is
// a length.
const ENGLISH_MILLION = /^(0|[1-9]\d*)(?:[,.](\d+))?(?:m|\s*mil|\s*million)$/;
const COMMA_GROUPED = /^[1-9]\d{0,2}(?:,\d{3})+$/;

/**
 * Like `parseVnMoney`, and also "2.5m", "2 million", and "150,000". What the
 * Vietnamese syntax reads keeps its reading. For the words of a quick add
 * sentence (ADR-091).
 */
export function parseQuickMoney(text: string): bigint | null {
  return parseVnMoney(text) ?? readWith(text, toEnglishDigits);
}

const BELOW_THOUSAND = /^[1-9]\d{0,2}$/;

/**
 * What an amount field holds: as `parseQuickMoney`, and also a bare number below
 * 1000, since all that is typed there is the amount (ADR-094).
 */
export function parseMoneyField(text: string): bigint | null {
  return (
    parseQuickMoney(text) ??
    readWith(text, (digits) => (BELOW_THOUSAND.test(digits) ? digits : null))
  );
}

function readWith(
  text: string,
  read: (normalized: string) => string | null,
): bigint | null {
  // Vietnamese keyboards may send "củ" and "lít" in decomposed form.
  const normalized = text.normalize('NFC').toLowerCase().trim();
  if (normalized.length > MAX_INPUT_LENGTH) return null;

  const digits = read(normalized.replace(CURRENCY_SUFFIX, ''));
  if (digits === null) return null;

  const amount = BigInt(digits);
  return amount >= 1n && amount <= MAX_VND_AMOUNT ? amount : null;
}

function toEnglishDigits(text: string): string | null {
  const million = ENGLISH_MILLION.exec(text);
  if (million) {
    const [, whole = '', fraction = ''] = million;
    // Before three digits, either separator could group thousands, and taking
    // "1,500m" for 1.5m would be a thousand times too little (ADR-093).
    if (fraction.length > 2) return null;
    return shift(whole, fraction, 'tr');
  }
  return COMMA_GROUPED.test(text) ? text.replaceAll(',', '') : null;
}

function toDigits(text: string): string | null {
  const decimal = DECIMAL_WITH_UNIT.exec(text);
  if (decimal) {
    const [, whole = '', separator, fraction = '', unit = ''] = decimal;
    // "1.250tr" could also be a thousands group, so it is rejected.
    if (separator === '.' && fraction.length > 2) return null;
    return shift(whole, fraction, unit);
  }

  const withUnit = WHOLE_WITH_UNIT.exec(text);
  if (withUnit) {
    const [, whole = '', unit = '', trailing = ''] = withUnit;
    return shift(whole, trailing, unit);
  }

  if (DOT_GROUPED.test(text)) return text.replaceAll('.', '');
  return BARE.test(text) ? text : null;
}

// Works on digit strings so that no amount ever passes through a float.
function shift(whole: string, fraction: string, unit: string): string | null {
  const places = UNIT_DIGITS[unit];
  if (places === undefined || fraction.length > places) return null;
  return whole + fraction.padEnd(places, '0');
}

/**
 * Formats đồng with dot thousands separators and a true minus sign. The
 * currency symbol and any plus sign are left to the caller.
 */
export function formatVnd(amount: bigint): string {
  const negative = amount < 0n;
  const grouped = (negative ? -amount : amount)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, '.');
  return negative ? `\u2212${grouped}` : grouped;
}
