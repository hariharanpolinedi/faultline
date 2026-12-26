import { CUSTOMER } from './draft.js';

export const BOX = { width: 168, height: 92 };
const GAP = { x: 104, y: 28 };
const MARGIN = 2;

/**
 * Places the customer on the left and each service one column to the right of
 * the last service that calls it. Services in the same column are stacked.
 */
export function layOut({ services, calls }) {
  const columns = new Map([[CUSTOMER, 0], ...services.map((service) => [service.key, 1])]);

  // Push each called service to the right of its caller. The number of rounds is
  // limited, so a half-finished draft whose calls go in a circle still draws.
  for (let round = 0; round < services.length; round += 1) {
    for (const { from, to } of calls) {
      if (!columns.has(from) || !columns.has(to)) continue;
      const wanted = Math.min(columns.get(from) + 1, services.length);
      if (wanted > columns.get(to)) columns.set(to, wanted);
    }
  }

  const stacks = Map.groupBy(columns.keys(), (key) => columns.get(key));
  const tallest = Math.max(...[...stacks.values()].map((stack) => stack.length));
  const heightOf = (count) => count * BOX.height + (count - 1) * GAP.y;

  const places = new Map();
  for (const [column, stack] of stacks) {
    const top = (heightOf(tallest) - heightOf(stack.length)) / 2;
    stack.forEach((key, row) => places.set(key, {
      x: MARGIN + column * (BOX.width + GAP.x),
      y: MARGIN + top + row * (BOX.height + GAP.y),
    }));
  }

  const lastColumn = Math.max(...stacks.keys());
  return {
    places,
    width: lastColumn * (BOX.width + GAP.x) + BOX.width + 2 * MARGIN,
    height: heightOf(tallest) + 2 * MARGIN,
  };
}
