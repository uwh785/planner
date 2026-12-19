/** A class placed on the week grid, in minutes from midnight. */
export interface TimedClass {
  id: string;
  startMinute: number;
  endMinute: number;
}

export interface PlacedClass<T extends TimedClass> {
  item: T;
  /** Side-by-side slot among the classes it overlaps, from 0. */
  lane: number;
  /** How many slots its overlapping group needs. */
  lanes: number;
}

/**
 * The hours the grid shows: from the hour of the earliest start to the hour
 * after the latest end, at least `minSpan` hours; 8:00–18:00 when empty.
 */
export function hourRange(
  classes: readonly TimedClass[],
  minSpan = 6,
): { from: number; to: number } {
  if (classes.length === 0) return { from: 8, to: 18 };
  const from = Math.floor(Math.min(...classes.map(c => c.startMinute)) / 60);
  const end = Math.ceil(Math.max(...classes.map(c => c.endMinute)) / 60);
  return { from, to: Math.min(24, Math.max(end, from + minSpan)) };
}

/**
 * One day's classes with lanes, so overlapping classes sit side by side
 * instead of on top of each other. Classes that only touch (one ends as the
 * next starts) do not overlap.
 */
export function placeDay<T extends TimedClass>(
  classes: readonly T[],
): PlacedClass<T>[] {
  const sorted = [...classes].sort(
    (a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute,
  );
  const placed: PlacedClass<T>[] = [];
  let group: PlacedClass<T>[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    for (const p of group) p.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const item of sorted) {
    if (item.startMinute >= groupEnd) closeGroup();
    let lane = laneEnds.findIndex(end => end <= item.startMinute);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.endMinute;
    const p = { item, lane, lanes: 1 };
    group.push(p);
    placed.push(p);
    groupEnd = Math.max(groupEnd, item.endMinute);
  }
  closeGroup();
  return placed;
}
