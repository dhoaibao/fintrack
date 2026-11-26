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
