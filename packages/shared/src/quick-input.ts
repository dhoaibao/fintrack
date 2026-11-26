// A comma with a digit on both sides is a decimal ("1,2tr"), not a separator.
const SEPARATOR = /\r\n?|\n|(?<!\d),|,(?!\d)/;

/** Splits a quick-add sentence into one trimmed string per item. */
export function splitQuickInput(text: string): string[] {
  return text
    .split(SEPARATOR)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
