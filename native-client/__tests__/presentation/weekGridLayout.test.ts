import { hourRange, placeDay } from '@/presentation/format/weekGridLayout';

const c = (id: string, from: number, to: number) => ({
  id,
  startMinute: from * 60,
  endMinute: to * 60,
});

describe('hourRange', () => {
  it('spans the earliest start to the latest end, rounded out to hours', () => {
    expect(
      hourRange([
        { id: 'a', startMinute: 13 * 60 + 30, endMinute: 15 * 60 },
        { id: 'b', startMinute: 17 * 60, endMinute: 19 * 60 + 10 },
      ]),
    ).toEqual({ from: 13, to: 20 });
  });

  it('shows at least six hours, never past midnight, and a workday when empty', () => {
    expect(hourRange([c('a', 9, 10)])).toEqual({ from: 9, to: 15 });
    expect(hourRange([c('a', 21, 23)])).toEqual({ from: 21, to: 24 });
    expect(hourRange([])).toEqual({ from: 8, to: 18 });
  });
});

describe('placeDay', () => {
  it('keeps back-to-back classes in one lane', () => {
    const placed = placeDay([c('b', 15, 17), c('a', 13, 15), c('c', 17, 19)]);
    expect(placed.map(p => [p.item.id, p.lane, p.lanes])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
      ['c', 0, 1],
    ]);
  });

  it('puts overlapping classes side by side and reuses a freed lane', () => {
    const placed = placeDay([c('a', 13, 16), c('b', 14, 15), c('c', 15, 17)]);
    expect(placed.map(p => [p.item.id, p.lane, p.lanes])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 1, 2],
    ]);
  });
});
