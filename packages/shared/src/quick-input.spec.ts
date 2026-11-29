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
    // 16 characters, the most such a part can have.
    [`a 1k, chia${' '.repeat(11)}3`, [`a 1k chia${' '.repeat(11)}3`]],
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
    'chia 3 người',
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
    // 17 characters, one more than a part that is only a split can have.
    `chia${' '.repeat(12)}3`,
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
  ])('reads a long text in time: %s', (_shape, text) => {
    const startedAt = performance.now();
    splitQuickInput(text);

    expect(performance.now() - startedAt).toBeLessThan(2000);
  });
});
