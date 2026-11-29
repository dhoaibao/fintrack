// A comma with a digit on both sides is a decimal ("1,2tr"), not a separator.
const SEPARATOR = /\r\n?|\n|(?<!\d),|,(?!\d)/;

// "chia N" with N from 2 to 100, and nothing else: only what the rule engine
// reads as a split, so that every part that is joined gets its question.
const SPLIT_ONLY = /^chia\s+([2-9]|[1-9]\d|100)$/i;
// Checked first, so that the pattern above never runs over a long part.
const MAX_SPLIT_ONLY = 16;
const HOLDS_CHIA = /(?:^|\s)chia(?=\s|$)/i;

/**
 * Splits a quick-add sentence into one trimmed string per item. A part that
 * only says how to split, as in "lẩu 900k, chia 3", is no item of its own: it
 * joins the part before it, unless that one already says "chia" (ADR-028).
 */
export function splitQuickInput(text: string): string[] {
  // Whether an item says "chia" is kept, so that no item is searched twice.
  const items: { text: string; splits: boolean }[] = [];
  for (const raw of text.split(SEPARATOR)) {
    const part = raw.trim();
    if (part === '') continue;
    const previous = items.at(-1);
    if (
      previous &&
      !previous.splits &&
      part.length <= MAX_SPLIT_ONLY &&
      SPLIT_ONLY.test(part)
    ) {
      // With a space: a comma left here would stick to the word before it.
      previous.text = `${previous.text} ${part}`;
      previous.splits = true;
    } else {
      items.push({ text: part, splits: HOLDS_CHIA.test(part) });
    }
  }
  return items.map((item) => item.text);
}
