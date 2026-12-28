// The lightweight goo: the same neck as goo-gl.js, but in one flat colour. Has
// the same functions, so cursor.js can use either.
const SVG_NS = 'http://www.w3.org/2000/svg';

const pt = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

// Draws in `svg`, in the fill it already has
export function createSvgRenderer(svg) {
  const group = document.createElementNS(SVG_NS, 'g');
  svg.prepend(group); // under the circle
  let used = 0;

  return {
    prepare() {},

    begin() {
      used = 0;
      for (const path of group.children) path.setAttribute('d', '');
    },

    // One path per goo: in a shared one, overlapping goo could cut holes
    draw({ sides: [a, b] }) {
      const path = group.children[used] ?? group.appendChild(document.createElementNS(SVG_NS, 'path'));
      used += 1;
      path.setAttribute(
        'd',
        `M${pt(a[0])}C${pt(a[1])} ${pt(a[2])} ${pt(a[3])}L${pt(b[3])}C${pt(b[2])} ${pt(b[1])} ${pt(b[0])}Z`,
      );
    },

    destroy() {
      group.remove();
    },
  };
}
