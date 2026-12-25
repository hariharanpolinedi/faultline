/** Remembers what is due at each future step, in the order it was added. */
export function createTimetable() {
  const itemsByStep = new Map();

  return {
    add(step, item) {
      if (!itemsByStep.has(step)) itemsByStep.set(step, []);
      itemsByStep.get(step).push(item);
    },
    /** Returns the items due at `step` and forgets them. */
    take(step) {
      const items = itemsByStep.get(step) ?? [];
      itemsByStep.delete(step);
      return items;
    },
  };
}
