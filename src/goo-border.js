// The goo of a box that is only a border: the line itself is pulled out, along
// the neck and around the circle. In SVG, for both versions of the cursor.
import { behind, parse } from './contrast.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

const pt = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

// The width of the border in px, or 0 if `frame` is more than an even, solid line
export function borderWidth(el, frame) {
  if (el.matches('img, video') || el.querySelector('img, video')) return 0;
  const style = getComputedStyle(frame);
  const [line, ...others] = SIDES.map((side) => (
    ['Width', 'Style', 'Color'].map((part) => style[`border${side}${part}`]).join()
  ));
  if (style.borderTopStyle !== 'solid' || others.some((other) => other !== line)) return 0;
  if (style.backgroundImage !== 'none' || parse(style.backgroundColor)[3] > 0) return 0;
  return parseFloat(style.borderTopWidth);
}

// Has the same functions as the other two renderers
export function createBorderRenderer(svg) {
  const group = document.createElementNS(SVG_NS, 'g');
  group.style.fill = 'none';
  svg.prepend(group); // under the circle
  let used = 0;
  let last = null; // the line around the circle, kept after the snap

  function stroke(d, { color, width }, opacity = 1) {
    const path = group.children[used] ?? group.appendChild(document.createElementNS(SVG_NS, 'path'));
    used += 1;
    path.setAttribute('d', d);
    path.style.stroke = color;
    path.style.strokeWidth = width;
    path.style.opacity = opacity;
  }

  return {
    begin() {
      used = 0;
      for (const path of group.children) path.setAttribute('d', '');
    },

    // `outline` runs through the middle of the border
    draw({ frame, sides: [a, b], ends, outline, ball }) {
      const { borderTopColor: color, borderTopWidth } = getComputedStyle(frame);
      const line = { color, width: parseFloat(borderTopWidth) };

      // The real border is still there: paint over it where it was pulled away.
      // Not over a picture, there it stays closed.
      const page = behind(frame);
      const from = ends[0] + 0.5; // or there is a gap where the two lines meet
      const to = ends[1] - 0.5;
      if (page && to > from) {
        const steps = 16;
        const points = Array.from({ length: steps + 1 }, (_, i) => {
          const { x, y } = outline.at(from + ((to - from) * i) / steps);
          return pt([x, y]);
        });
        stroke(`M${points.join('L')}`, { color: page, width: line.width + 1 });
      }

      // Around the far side of the circle, or up to it if it stays in its colour.
      // After the snap the two sides meet in the tip.
      let across = `L${pt(b[0])}`;
      if (ball) {
        const { r, cos, axis, across: v } = ball;
        const clockwise = axis[0] * v[1] - axis[1] * v[0] < 0;
        across = `A${pt([r, r])} 0 ${Number(cos > 0)} ${Number(clockwise)} ${pt(b[0])}`;
        last = line;
      } else if (Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) > 0.01) {
        across = `M${pt(b[0])}`;
      }
      stroke(`M${pt(a[3])}C${pt(a[2])} ${pt(a[1])} ${pt(a[0])}${across}C${pt(b[1])} ${pt(b[2])} ${pt(b[3])}`, line);
    },

    // The circle on its own after the snap, with its tail. It fades as the
    // colour comes back.
    drawCircle({ x, y, r, ux, uy, squash, tail }, melt) {
      const point = ([along, side]) => pt([x + ux * along - uy * side, y + uy * along + ux * side]);
      const mirror = ([along, side]) => [along, -side];
      const rx = r * (1 + squash);
      const ry = r * (1 - squash);
      const arc = `A${pt([rx, ry])} ${((Math.atan2(uy, ux) * 180) / Math.PI).toFixed(2)}`;
      let d = `M${point([rx, 0])}${arc} 1 1 ${point([-rx, 0])}${arc} 1 1 ${point([rx, 0])}Z`;
      if (tail) {
        const [[baseX, baseY], bend, tip] = tail;
        const base = [baseX * (1 + squash), baseY * (1 - squash)];
        d = `M${point(base)}${arc} 1 1 ${point(mirror(base))}Q${point(mirror(bend))} ${point(tip)}Q${point(bend)} ${point(base)}Z`;
      }
      stroke(d, last, 1 - melt);
    },

    destroy() {
      group.remove();
    },
  };
}
