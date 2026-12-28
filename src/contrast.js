// Finds out when the circle is over something in its own colour, where it would
// be invisible, and which colour does show there.
const TOO_CLOSE = 0.3; // distance between two colours, each [r, g, b] from 0 to 1
const DARK = '#141417';
const LIGHT = '#fff';

const known = new Map();
let context = null;

// Any CSS colour as [r, g, b, alpha] from 0 to 1
export function parse(css) {
  if (!known.has(css)) {
    context ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = css;
    context.fillRect(0, 0, 1, 1);
    if (known.size > 200) known.clear(); // a background that is animated
    known.set(css, [...context.getImageData(0, 0, 1, 1).data].map((n) => n / 255));
  }
  return known.get(css);
}

// The flat colour behind an element, or null if there is a picture
function backgroundOf(el) {
  for (let node = el; node; node = node.parentElement) {
    if (node.matches('img, video, canvas, picture, iframe')) return null;
    const { backgroundColor, backgroundImage } = getComputedStyle(node);
    if (backgroundImage !== 'none') return null;
    const color = parse(backgroundColor);
    if (color[3] > 0.5) return color;
  }
  return null;
}

// The colour behind an element that is see-through itself, or null if there is a picture
export function behind(el) {
  const layers = [];
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { backgroundColor, backgroundImage } = getComputedStyle(node);
    if (backgroundImage !== 'none') return null;
    layers.push(parse(backgroundColor));
    if (layers.at(-1)[3] === 1) break;
  }
  const mixed = layers.reduceRight(
    (under, [r, g, b, alpha]) => [r, g, b].map((n, i) => under[i] + (n - under[i]) * alpha),
    [1, 1, 1], // a page without a background
  );
  return `rgb(${mixed.map((n) => Math.round(n * 255)).join(' ')})`;
}

// The colour for a circle in `color` over `el`, or null if it can stay as it is
export function contrastOver(el, color) {
  const background = backgroundOf(el);
  if (!background) return null;
  const own = parse(color);
  if (Math.hypot(...[0, 1, 2].map((i) => own[i] - background[i])) > TOO_CLOSE) return null;
  const [r, g, b] = background;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? DARK : LIGHT;
}
