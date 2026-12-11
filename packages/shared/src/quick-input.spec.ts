import { describe, expect, it } from 'vitest';
import { splitQuickInput } from './quick-input.js';

describe('splitQuickInput', () => {
  it.each<[string, string[]]>([
    [
      'cf 35k tiền mặt, grab 52k momo\nlẩu với team 420k chia 4',
      ['cf 35k tiền mặt', 'grab 52k momo', 'lẩu với team 420k chia 4'],
    ],
    ['cf 35k,grab 52k', ['cf 35k', 'grab 52k']],
    ['lẩu 1,2tr', ['lẩu 1,2tr']],
    ['lẩu 1,2tr, cf 35k', ['lẩu 1,2tr', 'cf 35k']],
    ['35000,40000', ['35000,40000']],
    ['giá 1, 2 người', ['giá 1', '2 người']],
    ['cf 35k ,5 người', ['cf 35k', '5 người']],
    ['a ,, b\r\n\n c ', ['a', 'b', 'c']],
    ['a\rb', ['a', 'b']],
    ['\u00a0cf 35k\u00a0', ['cf 35k']],
    ['', []],
    ['  \n , ', []],
  ])('splits %j', (text, expected) => {
    expect(splitQuickInput(text)).toEqual(expected);
  });
});

describe('a part that only says how to split (ADR-028)', () => {
  it.each<[string, string[]]>([
    ['lẩu 900k, chia 3', ['lẩu 900k chia 3']],
    ['lẩu 900k,chia 3', ['lẩu 900k chia 3']],
    ['lẩu 420k\nChia 4', ['lẩu 420k Chia 4']],
    ['lẩu 420k\r\nchia 4', ['lẩu 420k chia 4']],
    ['lẩu 420k, CHIA\t2', ['lẩu 420k CHIA\t2']],
    // 24 characters, the most such a part can have.
    [`a 1k, chia${' '.repeat(19)}3`, [`a 1k chia${' '.repeat(19)}3`]],
    // ADR-029: "người" after the number, with or without its accents.
    ['karaoke 600k, chia 3 người', ['karaoke 600k chia 3 người']],
    ['lẩu 900k,chia 3 nguoi', ['lẩu 900k chia 3 nguoi']],
    ['lẩu 900k\nChia 3 Người', ['lẩu 900k Chia 3 Người']],
    ['lẩu 900k, CHIA 3 NGƯỜI', ['lẩu 900k CHIA 3 NGƯỜI']],
    ['lẩu 900k, chia\t100  người', ['lẩu 900k chia\t100  người']],
    // Decomposed, which is 17 characters for the part, and kept as typed.
    [
      'lẩu 900k, chia 100 người'.normalize('NFD'),
      ['lẩu 900k chia 100 người'.normalize('NFD')],
    ],
    ['lẩu 420k, chia 100', ['lẩu 420k chia 100']],
    // After the comma of a decimal, which stays.
    ['lẩu 1,2tr, chia 3', ['lẩu 1,2tr chia 3']],
    ['lẩu 900k, chia 3, cf 35k', ['lẩu 900k chia 3', 'cf 35k']],
    ['a 1k, chia 2, b 2k, chia 3', ['a 1k chia 2', 'b 2k chia 3']],
    ['lương 10tr, chia 2', ['lương 10tr chia 2']],
    ['lẩu, chia 3', ['lẩu chia 3']],
    // "chiá" is another word.
    ['chiá 1k, chia 3', ['chiá 1k chia 3']],
    ['lẩu 900k, chia 3'.normalize('NFD'), ['lẩu 900k chia 3'.normalize('NFD')]],
  ])('joins it to the one before: %j', (text, expected) => {
    expect(splitQuickInput(text)).toEqual(expected);
  });

  it.each([
    'Chia 3.',
    'chia 3 người nhé',
    'chia 3 người.',
    'chia 3 người người',
    'chia 3 người 2',
    'chia 3 ng',
    'chia 3người',
    'chia người',
    'chia người 3',
    'chia 1 người',
    'chia 101 người',
    'chia cho 3',
    'chia đều 3 người',
    'chia đôi',
    'chia doi',
    'chia ba',
    'chia 3 với Nam',
    'chia 3 nhé',
    'chia tiền nhà 500k',
    'chia 500k cho 3',
    'chia 1',
    'chia 0',
    'chia 101',
    'chia 1000',
    'chia 03',
    'chia 3 chia 2',
    'chia3',
    'chia          3  .',
    // 25 characters, one more than a part that is only a split can have.
    `chia${' '.repeat(20)}3`,
    'phần chia 3',
  ])('leaves %j as a part of its own', (part) => {
    expect(splitQuickInput(`lẩu 900k, ${part}`)).toEqual(['lẩu 900k', part]);
  });

  it.each<[string, string[]]>([
    ['chia 3', ['chia 3']],
    // Not joined forward, and nothing joins a part that says "chia".
    ['chia 3, lẩu 900k', ['chia 3', 'lẩu 900k']],
    ['chia 3, chia 2', ['chia 3', 'chia 2']],
    ['lẩu 900k, chia 3, chia 2', ['lẩu 900k chia 3', 'chia 2']],
    ['lẩu 900k chia 4, chia 2', ['lẩu 900k chia 4', 'chia 2']],
    ['lẩu CHIA đôi 900k, chia 2', ['lẩu CHIA đôi 900k', 'chia 2']],
    ['Chia 900k, chia 2', ['Chia 900k', 'chia 2']],
    ['chia 3 người, lẩu 900k', ['chia 3 người', 'lẩu 900k']],
    ['lẩu 900k, chia 3 người, chia 2', ['lẩu 900k chia 3 người', 'chia 2']],
    ['lẩu 900k chia 4, chia 2 người', ['lẩu 900k chia 4', 'chia 2 người']],
  ])('joins nothing more than that in %j', (text, expected) => {
    expect(splitQuickInput(text)).toEqual(expected);
  });

  const SIZE = 1_000_000;
  const fill = (unit: string) => unit.repeat(Math.floor(SIZE / unit.length));

  // The text is what a user, or anyone calling the API, chose to send.
  it.each([
    ['split parts in a row', fill(', chia 3')],
    ['one long part, then split parts', fill('a') + fill(', chia 3')],
    ['a join after every item', fill('a, chia 3, ')],
    ['spaces inside a split part', `a, chia${fill(' ')}3`],
    ['marks after "chia"', `a, chia${fill('́')}`],
    ['marks after a split part', `a, chia 3${fill('́')}`],
    ['many words "chia" in one part', `${fill('chia ')}, chia 3`],
    ['spaces before a word', `${fill(' ')}a, chia 3`],
    ['commas only', fill(',')],
    ['a join with "người" after every item', fill('a, chia 3 người, ')],
    // Two marks that have to be put in order, which `normalize` does slowly.
    [
      'unordered marks after a split part with "người"',
      `a, chia 3 người${fill(String.fromCharCode(0x301, 0x323))}`,
    ],
  ])('reads a long text in time: %s', (_shape, text) => {
    const startedAt = performance.now();
    splitQuickInput(text);

    expect(performance.now() - startedAt).toBeLessThan(2000);
  });
});

describe('the English split words (ADR-091)', () => {
  it.each([
    ['pizza 400k, split 4', ['pizza 400k split 4']],
    ['pizza 400k, Split 4 people', ['pizza 400k Split 4 people']],
    ['pizza 400k\nsplit 100', ['pizza 400k split 100']],
    ['pizza 400k, split 4 ways', ['pizza 400k', 'split 4 ways']],
    ['pizza 400k, split 3 người', ['pizza 400k', 'split 3 người']],
    ['lẩu 900k, chia 3 people', ['lẩu 900k', 'chia 3 people']],
    ['pizza 400k split 4, split 2', ['pizza 400k split 4', 'split 2']],
    ['pizza 400k split 4, chia 2', ['pizza 400k split 4', 'chia 2']],
    // "split" before no count is a word of the title.
    ['banana split 45k, chia 3', ['banana split 45k chia 3']],
  ])('reads %j', (text, items) => {
    expect(splitQuickInput(text)).toEqual(items);
  });
});
