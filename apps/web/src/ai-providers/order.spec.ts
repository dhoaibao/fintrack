import { describe, expect, it } from 'vitest';
import { announcements } from './chain.js';
import { inOrder, moveId } from './order.js';
import { profile } from './test-api.js';

describe('moving a profile in the chain', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it.each<[string, string, string[]]>([
    ['d', 'a', ['d', 'a', 'b', 'c']],
    ['a', 'c', ['b', 'c', 'a', 'd']],
    ['b', 'c', ['a', 'c', 'b', 'd']],
    ['c', 'b', ['a', 'c', 'b', 'd']],
  ])('moves %s to the place of %s', (active, over, expected) => {
    expect(moveId(ids, active, over)).toEqual(expected);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });

  it.each<[string, string | null]>([
    ['a', 'a'],
    ['a', null],
    ['a', 'gone'],
    ['gone', 'a'],
  ])('changes nothing for %s over %s', (active, over) => {
    expect(moveId(ids, active, over)).toBeNull();
  });

  it('keeps an item that the order does not name, at the end', () => {
    const items = [{ id: 'a' }, { id: 'new' }, { id: 'b' }];

    expect(inOrder(items, ['b', 'gone', 'a']).map((item) => item.id)).toEqual([
      'b',
      'a',
      'new',
    ]);
  });
});

describe('what a screen reader hears during a drag', () => {
  const [first, second] = [profile(1), profile(2)];
  const spoken = announcements([first!, second!]);
  const active = { id: second!.id } as Parameters<
    typeof spoken.onDragStart
  >[0]['active'];
  const over = (target: string) =>
    ({ id: target }) as NonNullable<
      Parameters<typeof spoken.onDragEnd>[0]['over']
    >;

  it('names the profile and its place, never an id', () => {
    expect(spoken.onDragStart({ active })).toBe(
      'Đã nhấc Hồ sơ 2, vị trí 2 trên 2.',
    );
    expect(spoken.onDragOver({ active, over: over(first!.id) })).toBe(
      'Hồ sơ 2 đang ở vị trí 1 trên 2.',
    );
    expect(spoken.onDragOver({ active, over: null })).toBe(
      'Hồ sơ 2 đang ở ngoài chuỗi.',
    );
    expect(spoken.onDragEnd({ active, over: over(first!.id) })).toBe(
      'Đã đặt Hồ sơ 2 ở vị trí 1 trên 2.',
    );
    expect(spoken.onDragEnd({ active, over: null })).toBe(
      'Đã đặt Hồ sơ 2 về chỗ cũ.',
    );
    expect(spoken.onDragCancel({ active, over: null })).toBe(
      'Đã hủy, Hồ sơ 2 về chỗ cũ.',
    );
  });
});
