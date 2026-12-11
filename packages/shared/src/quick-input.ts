// A comma with a digit on both sides is a decimal ("1,2tr"), not a separator.
const SEPARATOR = /\r\n?|\n|(?<!\d),|,(?!\d)/;

// "chia N" with N from 2 to 100, alone or followed by "người", and "split N"
// alone or followed by "people". The rule engine reads the first two words as a
// split, so that its joined item gets the question.
const SPLIT_ONLY =
  /^(?:chia\s+([2-9]|[1-9]\d|100)(?:\s+(?:người|nguoi))?|split\s+([2-9]|[1-9]\d|100)(?:\s+people)?)$/i;
// Checked first, so that neither the pattern above nor `normalize`, which is
// quadratic on a long run of combining marks, ever sees a long part. A
// decomposed "chia 100 người" has 17 characters.
const MAX_SPLIT_ONLY = 24;
// "split" counts only before a count: "banana split" is a title.
const HOLDS_SPLIT =
  /(?:^|\s)(?:chia(?=\s|$)|split\s+(?:100|[1-9]\d|[2-9])(?=\s|$))/i;

/**
 * Splits a quick-add sentence into one trimmed string per item. A part that
 * only says how to split, as in "lẩu 900k, chia 3 người", is no item of its
 * own: it joins the part before it, unless that one already says how to split
 * (ADR-028, ADR-029, ADR-091).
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
      SPLIT_ONLY.test(part.normalize('NFC'))
    ) {
      // With a space: a comma left here would stick to the word before it.
      previous.text = `${previous.text} ${part}`;
      previous.splits = true;
    } else {
      items.push({ text: part, splits: HOLDS_SPLIT.test(part) });
    }
  }
  return items.map((item) => item.text);
}
