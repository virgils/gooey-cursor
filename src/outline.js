// The edge of a thumbnail that goo sticks to, as one line: a place on it is a
// distance in px, clockwise from the start of the top edge. Either one straight
// side, or, without `side`, all the way round a box with round corners.
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Clockwise, each with its outward normal
const SIDES = [
  { name: 'top', nx: 0, ny: -1 },
  { name: 'right', nx: 1, ny: 0 },
  { name: 'bottom', nx: 0, ny: 1 },
  { name: 'left', nx: -1, ny: 0 },
];

const MAX_TURN = 0.7; // radians of a corner that one half of the goo may cover

export function createOutline({ left, right, top, bottom, corner }, side) {
  const width = right - left - 2 * corner;
  const height = bottom - top - 2 * corner;
  const arc = (Math.PI / 2) * corner;
  const perimeter = 2 * (width + height) + 4 * arc;

  // Each straight part, with the point it starts from. A corner follows it.
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
  let total = 0;
  const parts = SIDES.map(({ name, nx, ny }, i) => {
    const length = nx ? height : width;
    const [x, y] = corners[i];
    const part = { name, nx, ny, length, start: total, x: x - ny * corner, y: y + nx * corner };
    total += length + arc;
    return part;
  });

  const only = parts.find(({ name }) => name === side);
  const lap = (s) => Math.floor(s / perimeter) * perimeter;
  const partAt = (s) => only ?? parts.findLast(({ start }) => start <= s) ?? parts[0];

  // The point there, and which way is out
  function at(place) {
    const s = only ? place : place - lap(place);
    const { nx, ny, length, start, x, y } = partAt(s);
    const along = s - start;
    if (only || along <= length) return { x: x - ny * along, y: y + nx * along, nx, ny };
    const angle = (along - length) / corner;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const outX = nx * cos - ny * sin;
    const outY = ny * cos + nx * sin;
    // From the centre of the corner
    return {
      x: x - ny * length + (outX - nx) * corner,
      y: y + nx * length + (outY - ny) * corner,
      nx: outX,
      ny: outY,
    };
  }

  // How far a point is from the edge (negative inside), and where along it
  function locate(p) {
    const seen = parts.map((part) => {
      const dx = p.x - part.x;
      const dy = p.y - part.y;
      return { part, d: dx * part.nx + dy * part.ny, along: dy * part.nx - dx * part.ny };
    });
    if (only) {
      const { d, along } = seen.find(({ part }) => part === only);
      return { d, along: only.start + along };
    }
    // In the corner after a part: past its end, and before the next one's start
    for (const [i, { part, d, along }] of seen.entries()) {
      const next = seen[(i + 1) % 4];
      if (along > part.length && next.along < 0) {
        const angle = Math.atan2(along - part.length, d + corner);
        return {
          d: Math.hypot(along - part.length, d + corner) - corner,
          along: part.start + part.length + clamp(angle, 0, Math.PI / 2) * corner,
        };
      }
    }
    const { part, d, along } = seen.reduce((a, b) => (b.d > a.d ? b : a));
    return { d, along: part.start + clamp(along, 0, part.length) };
  }

  // How much of the first `s` px is corner
  function cornerUpTo(s) {
    const rest = s - lap(s);
    const inParts = parts.reduce((sum, { start, length }) => sum + clamp(rest - start - length, 0, arc), 0);
    return (lap(s) / perimeter) * 4 * arc + inParts;
  }

  const min = only ? only.start : -Infinity;
  const max = only ? only.start + only.length : Infinity;

  return {
    round: !only,
    at,
    locate,
    min,
    max,
    perimeter,
    // From this edge to the opposite one
    inside: only
      ? (only.nx ? right - left : bottom - top)
      : Math.min(right - left, bottom - top),

    // The same place as `s`, counted in the lap that is closest to `other`
    nearest: (s, other) => (only ? s : s + Math.round((other - s) / perimeter) * perimeter),

    // How wide goo can be on one side of its foot. `wanted` is negative backwards.
    widthAt(foot, wanted) {
      const size = Math.abs(wanted);
      if (only) return Math.min(size, wanted < 0 ? foot - min : max - foot);
      const bent = Math.abs(cornerUpTo(foot + wanted) - cornerUpTo(foot));
      return size - Math.max(0, bent - MAX_TURN * corner);
    },

    // How far in the image can be stretched there. The lines inwards from a
    // corner meet in its centre, so no further than that.
    depthAt(place, depth) {
      if (only) return depth;
      const s = place - lap(place);
      const { start, length } = partAt(s);
      const along = s - start;
      return Math.min(depth, corner + Math.max(0, Math.min(along, length - along)));
    },
  };
}
