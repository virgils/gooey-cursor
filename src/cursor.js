// A circle in place of the mouse cursor. Leaving a thumbnail pulls its image
// along by a neck of goo, which thins as it stretches and snaps once the circle
// is far enough away. Drawn by goo-gl.js, or by the lighter goo-svg.js.
import { contrastOver } from './contrast.js';
import { borderWidth, createBorderRenderer } from './goo-border.js';
import { createSvgRenderer } from './goo-svg.js';
import { createOutline } from './outline.js';

export const DEFAULTS = {
  renderer: 'webgl', // or 'svg': lighter, plain goo without the image in it
  targets: '[data-goo]', // selector for the thumbnails
  links: 'a, button', // the circle grows over these, as the hand cursor is gone
  color: '#55b29f', // any CSS colour
  circle: 'image', // the image or border runs on into the circle; or 'color'
  // Keeps the circle visible: 'invert' inverts whatever is under it, 'switch'
  // turns it dark or white over its own colour, 'none' does nothing
  contrast: 'invert',
  radius: 10, // px, of the circle; the neck scales with it
  linkScale: 1.4,
  release: 72, // px between the edge and the circle's centre when it snaps
  followMs: 28, // how far the circle trails the mouse
  slideMs: 140, // how far the foot of the goo trails along the edge
  snapMs: 480,
  pull: 38, // px of the image that end up outside its frame, at most
  pullDepth: 72, // how far into the image the stretching reaches
  pullWidth: 56, // and how far to either side of the goo
  // Extra facts about one thumbnail, all optional. Called every frame while its
  // goo is out, so keep it light. Returns { frame, covers, depth, shade }: see
  // the README.
  describe: () => ({}),
};

const SVG_NS = 'http://www.w3.org/2000/svg';

const SIDES = ['left', 'right', 'top', 'bottom'];

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (dt, ms) => 1 - Math.exp(-dt / ms);
const pt = (x, y) => `${x.toFixed(2)} ${y.toFixed(2)}`;

function svgEl(name, parent) {
  const el = document.createElementNS(SVG_NS, name);
  parent.appendChild(el);
  return el;
}

// Returns a function that removes the cursor again. Its `update(options)` changes
// options on the go, all but `renderer` and `color`.
export function createGooeyCursor(options = {}) {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    return Object.assign(() => {}, { update() {} });
  }

  const o = { ...DEFAULTS, ...options };
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const svg = svgEl('svg', document.body);
  svg.setAttribute('class', 'gooey-cursor');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.fill = o.color;
  let renderer = null; // no goo until there is one
  if (o.renderer === 'svg') {
    renderer = createSvgRenderer(svg);
  } else {
    // Loaded only when used, to keep the SVG version light
    import('./goo-gl.js')
      .then(({ createGooRenderer }) => (signal.aborted ? null : createGooRenderer(getComputedStyle(svg).fill)))
      .catch(() => null)
      .then((webgl) => {
        if (signal.aborted) return;
        if (webgl) svg.before(webgl.canvas); // under the circle
        renderer = webgl ?? createSvgRenderer(svg);
      });
  }
  const borders = createBorderRenderer(svg); // for boxes that are only a border
  // The circle and its tail, and the same again on top for `contrast`
  const contrastSvg = svgEl('svg', document.body);
  contrastSvg.setAttribute('class', 'gooey-cursor');
  contrastSvg.setAttribute('aria-hidden', 'true');
  const [ball, contrastBall] = [svg, contrastSvg].map((parent) => {
    const group = svgEl('g', parent);
    const shape = { group, tail: svgEl('path', group), circle: svgEl('circle', group) };
    shape.circle.setAttribute('r', '1');
    return shape;
  });

  const mouse = { x: 0, y: 0 };
  const pos = { x: 0, y: 0 };
  let scale = 0;
  let visible = false;
  let overLink = false;
  let thumb = null; // the one under the circle
  let goos = []; // stuck to an edge, or shrinking back into it after the snap
  let tail = null; // what the circle keeps of the neck after the snap
  // Only with `circle: 'image'`
  let tint = 0; // 0 is a circle in the colour, 1 one full of image, or only a border
  let filledBy = null; // the renderer that draws the circle like that
  let contrast = 0; // 0 is the circle as it is, 1 the one on top
  let lastTime = 0;
  let rafId = 0;

  const rendererOf = (goo) => (goo.border ? borders : renderer);
  const thumbOf = (el) => el?.closest(o.targets) ?? null;

  // How the image moves along with goo of this length
  function pullFor(goo, m, foot, length) {
    const { outline } = m;
    const depth = Math.min(o.describe(goo.el).depth ?? o.pullDepth, outline.inside);
    // Over 0.6 of the depth the image would fold over itself
    const pull = Math.min(length * 0.6, o.pull, depth * 0.6);
    const spread = Math.min(o.pullWidth, outline.perimeter / 2);
    const reach = [Math.max(outline.min, foot - spread), Math.min(outline.max, foot + spread)];
    return { outline, foot, depth, pull, reach, spread: o.pullWidth };
  }

  // The part of a thumbnail that is not under a sticky header or the like
  function visibleRect(el) {
    const { frame = el, covers = [] } = o.describe(el);
    const { left, right, bottom, top: ownTop } = frame.getBoundingClientRect();
    if (right <= left || bottom <= ownTop) return null;
    const top = Math.max(ownTop, ...covers.filter(Boolean).map((cover) => cover.getBoundingClientRect().bottom));
    if (bottom <= top) return null;
    const { borderRadius, borderTopLeftRadius } = getComputedStyle(frame);
    const shortest = Math.min(right - left, bottom - ownTop);
    const size = parseFloat(borderTopLeftRadius) || 0;
    const wanted = borderTopLeftRadius.includes('%') ? (size / 100) * shortest : size;
    const corner = Math.min(wanted, (right - left) / 2, (bottom - top) / 2);
    // Goo follows corners that are round enough, and stays off the others.
    // Also off corners that differ, or are partly covered.
    const round = corner >= o.radius * 1.5 && top === ownTop && !borderRadius.includes(' ');
    return { left, right, top, bottom, corner, round, covered: top !== ownTop };
  }

  // The line through the middle of a border, on whole pixels as browsers draw it
  function insideBorder(rect, width) {
    const ratio = window.devicePixelRatio || 1;
    const inset = (side, sign) => Math.round(rect[side] * ratio) / ratio + (sign * width) / 2;
    return {
      left: inset('left', 1),
      right: inset('right', -1),
      top: inset('top', 1),
      bottom: inset('bottom', -1),
      corner: Math.max(0, rect.corner - width / 2),
    };
  }

  // The circle relative to the outline: `d` px out from it, `along` px down it
  function measure(goo) {
    const rect = visibleRect(goo.el);
    // Without a side the goo is on a round outline, which can stop being one
    if (!rect || rect.round !== !goo.side) return null;
    if (goo.border && goo.side === 'top' && rect.covered) return null; // no border to pull there
    const outline = createOutline(goo.border ? insideBorder(rect, goo.border) : rect, goo.side);
    return { outline, ...outline.locate(pos) };
  }

  // The edge the circle just went through, going from `from` to `pos`
  function crossedSide(rect, from) {
    const sides = SIDES.map((side) => {
      const axis = side === 'left' || side === 'right' ? 'x' : 'y';
      const before = from[axis] - rect[side];
      const after = pos[axis] - rect[side];
      return { side, crossed: before * after <= 0 && before !== after, gap: Math.abs(after) };
    });
    const crossed = sides.filter((s) => s.crossed);
    // None when the page scrolled under a still mouse: the nearest edge it is
    return (crossed.length ? crossed : sides).sort((a, b) => a.gap - b.gap)[0].side;
  }

  function stick(el, from) {
    const rect = renderer && visibleRect(el);
    if (!rect) return;
    const side = rect.round ? null : crossedSide(rect, from); // all one edge when round
    const current = goos.find((goo) => goo.el === el && !goo.snap);
    if (current && current.side === side) return;
    if (current) snap(current);
    // Decided once, as a hover style may still be fading out
    const border = borderWidth(el, o.describe(el).frame ?? el);
    const goo = { el, side, border, foot: 0, shape: null, snap: null };
    const m = measure(goo);
    if (!m || m.outline.max <= m.outline.min) return; // no straight part to stick to
    goo.foot = clamp(m.along, m.outline.min, m.outline.max);
    goos.push(goo);
  }

  function snap(goo, withTail = true) {
    const { shape } = goo;
    if (!shape) {
      goos = goos.filter((other) => other !== goo);
      return;
    }
    // The neck breaks in the middle: one half each
    const loose = Math.max(0, shape.length - o.radius);
    goo.snap = { time: 0, height: loose * 0.5, ...shape };
    if (withTail) tail = { time: 0, length: loose * 0.4, ux: shape.ux, uy: shape.uy };
  }

  // The foot trails freely along a straight edge. Round a bend it hurries as it
  // gets out of the circle's sight, or the neck would cut through the thumbnail.
  function slideTime(outline, foot, target) {
    const from = outline.at(foot);
    const to = outline.at(target);
    const bend = clamp((1 - from.nx * to.nx - from.ny * to.ny) * 4, 0, 1);
    const dx = pos.x - from.x;
    const dy = pos.y - from.y;
    const facing = clamp((dx * from.nx + dy * from.ny) / Math.max(Math.hypot(dx, dy), 0.01), 0, 1);
    return Math.max(1, o.slideMs * mix(1, facing, bend));
  }

  // The last two points of a side of the goo, arriving flat along the edge at
  // `base`. `width` is how far that is from the foot, `reach` the handle's part of it.
  function landing(outline, base, sign, width, reach) {
    const { x, y, nx, ny } = outline.at(base);
    const handle = width * reach * sign;
    return [[x + ny * handle, y - nx * handle], [x, y]];
  }

  // Neck from the circle to the edge. With `fills`, its image runs on into the
  // circle, which is then drawn along with it. Returns whether it was.
  function drawNeck(goo, dt, fills) {
    const m = measure(goo);
    if (!m) {
      goo.shape = null;
      snap(goo);
      return false;
    }
    if (m.d <= 0) {
      // Back on the thumbnail. If not, it is a fraction of a pixel short of
      // the edge, and the next frame will be past it.
      if (thumb === goo.el || m.d < -2) snap(goo, false);
      return false;
    }
    const r = o.radius * scale;
    const dist = m.d;
    const near = smooth(clamp(dist / o.radius, 0, 1)); // 0 right on the edge
    const { outline } = m;
    const target = clamp(outline.nearest(m.along, goo.foot), outline.min, outline.max);
    goo.foot = mix(goo.foot, target, ease(dt, slideTime(outline, goo.foot, target)));
    const foot = clamp(mix(target, goo.foot, near), outline.min, outline.max);

    const { x: footX, y: footY, nx, ny } = outline.at(foot);
    const length = Math.hypot(footX - pos.x, footY - pos.y);
    const pastCorner = !!goo.side && Math.abs(m.along - target) > o.radius * 1.5;
    if (length > o.release || pastCorner || r < 1) {
      snap(goo);
      return false;
    }

    const stretch = smooth(clamp((length - o.radius) / (o.release - o.radius), 0, 1));
    const half = mix(r, mix(r * 2.1, r * 1.1, stretch), near);
    const before = outline.widthAt(foot, -half);
    const after = outline.widthAt(foot, half);

    // Along the edge, and from the circle to the foot
    const tx = -ny;
    const ty = nx;
    const ux = length > 0.5 ? (footX - pos.x) / length : -nx;
    const uy = length > 0.5 ? (footY - pos.y) / length : -ny;
    let vx = -uy;
    let vy = ux;
    if (vx * tx + vy * ty < 0) {
      vx = -vx;
      vy = -vy;
    }

    // Where the neck leaves the circle, as an angle from its axis
    const touching = Math.acos(clamp(dist / Math.max(r, 0.01), 0, 1));
    const angle = touching + near * mix(0.95, 0.42, stretch);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Handles stop short of the axis, so the two sides never cross
    const pull = Math.min(length * 0.45, (0.8 * r * sin) / Math.max(cos, 0.25));

    const side = (sign, width) => {
      const x = pos.x + r * (ux * cos + vx * sin * sign);
      const y = pos.y + r * (uy * cos + vy * sin * sign);
      return [
        [x, y],
        [x + (ux * sin - vx * cos * sign) * pull, y + (uy * sin - vy * cos * sign) * pull],
        ...landing(outline, foot + width * sign, sign, width, 0.85),
      ];
    };
    // By distance too, so a circle halfway over the edge still stands out
    if (fills) tint = mix(tint, near, ease(dt, 90));
    const { frame = goo.el, shade } = o.describe(goo.el);
    rendererOf(goo).draw({
      el: goo.el,
      frame,
      shade,
      sides: [side(-1, before), side(1, after)],
      ends: [foot - before, foot + after],
      melt: 1 - tint,
      ball: fills ? { ...circleShape(), axis: [ux, uy], across: [vx, vy], cos, sin } : null,
      ...pullFor(goo, m, foot, dist),
    });
    goo.shape = { length, ux, uy, before, after };
    return fills;
  }

  // After the snap: the half on the edge sinks back into it
  function drawStump(goo, dt) {
    const s = goo.snap;
    s.time += dt;
    const m = measure(goo);
    const left = 1 - s.time / (o.snapMs * 0.6);
    if (!m || left <= 0) {
      goos = goos.filter((other) => other !== goo);
      return;
    }
    const height = s.height * left ** 3;
    const { outline } = m;
    const foot = clamp(goo.foot, outline.min, outline.max);
    const { x, y, nx, ny } = outline.at(foot);
    const before = Math.min(s.before, foot - outline.min);
    const after = Math.min(s.after, outline.max - foot);
    const round = Math.min(4, height / 2);
    // On a round edge a long handle would leave a bump at the very end
    const reach = goo.side ? 0.85 : mix(0.33, 0.85, smooth(clamp(height / 10, 0, 1)));
    const tip = [x + nx * height, y + ny * height];
    const side = (sign, width) => [
      tip,
      [tip[0] - ny * round * sign, tip[1] + nx * round * sign],
      ...landing(outline, foot + width * sign, sign, width, reach),
    ];
    const { frame = goo.el, shade } = o.describe(goo.el);
    rendererOf(goo).draw({
      el: goo.el,
      frame,
      shade,
      sides: [side(-1, before), side(1, after)],
      ends: [foot - before, foot + after],
      melt: 0,
      ...pullFor(goo, m, foot, height * 2),
    });
  }

  // The circle, with the other half of the neck springing back into it. `tail`
  // is one side of that half: a quadratic curve, in px along and across (ux, uy).
  function circleShape() {
    const r = o.radius * scale;
    const shape = { x: pos.x, y: pos.y, r, ux: 1, uy: 0, squash: 0, tail: null };
    if (!tail) return shape;
    const swing = Math.exp(-tail.time / 95) * Math.cos(tail.time / 38);
    const length = tail.length * swing;
    shape.ux = tail.ux;
    shape.uy = tail.uy;
    shape.squash = clamp(length / 60, -0.22, 0.12);
    if (length > 0.5 && r > 1) {
      const angle = 0.9;
      const x = r * Math.cos(angle);
      const y = r * Math.sin(angle);
      shape.tail = [[x, y], [x + y * 0.8, y * 0.2], [r + length, 0]];
    }
    return shape;
  }

  // `drawn`: the renderer already drew it, along with a neck
  function drawCircle(drawn) {
    const shape = circleShape();
    const { x, y, r, ux, uy, squash } = shape;
    if (filledBy && !drawn) filledBy.drawCircle(shape, 1 - tint);
    const hasImage = !!filledBy && filledBy !== borders;

    let d = '';
    if (shape.tail && !hasImage) {
      const point = ([along, across]) => pt(x + ux * along - uy * across, y + uy * along + ux * across);
      const [base, bend, tip] = shape.tail;
      const mirror = ([along, across]) => [along, -across];
      d = `M${point(base)}Q${point(bend)} ${point(tip)}Q${point(mirror(bend))} ${point(mirror(base))}Z`;
    }
    const rotate = (Math.atan2(uy, ux) * 180) / Math.PI;
    const transform =
      `translate(${pt(x, y)}) rotate(${rotate.toFixed(2)}) scale(${pt(r * (1 + squash), r * (1 - squash))})`;
    for (const { circle, tail: path } of [ball, contrastBall]) {
      circle.setAttribute('transform', transform);
      path.setAttribute('d', d);
    }

    // Inverted, the circle below has to go, or it would be inverted too.
    // Otherwise it stays until it is fully covered.
    const below = o.contrast === 'invert' ? 1 - contrast : Number(contrast < 1);
    ball.group.style.display = hasImage ? 'none' : '';
    // In a border, the colour fades out to leave only the line
    ball.group.style.opacity = filledBy === borders ? below * (1 - tint) : below;
    contrastSvg.style.display = contrast > 0 ? '' : 'none';
    contrastBall.group.style.opacity = contrast;
  }

  // Returns how much `contrast` there should be, with the circle over `el`
  function wantedContrast(el) {
    const invert = o.contrast === 'invert';
    contrastSvg.classList.toggle('gooey-cursor--invert', invert);
    // Goo is in the colour or the image, and the circle has to match it
    if (!el || o.contrast === 'none' || goos.some((goo) => !goo.snap)) return 0;
    if (invert) return 1;
    const color = contrastOver(el, getComputedStyle(svg).fill);
    if (color) contrastSvg.style.fill = color; // or the last one, while it fades out
    return color ? 1 : 0;
  }

  function tick(now) {
    const dt = lastTime ? Math.min(now - lastTime, 50) : 16;
    lastTime = now;
    const still = reduceMotion.matches;

    const from = { ...pos };
    const follow = still ? 1 : ease(dt, o.followMs);
    pos.x = mix(pos.x, mouse.x, follow);
    pos.y = mix(pos.y, mouse.y, follow);

    const targetScale = !visible ? 0 : overLink ? o.linkScale : 1;
    scale = still ? targetScale : mix(scale, targetScale, ease(dt, 70));

    const under = visible ? document.elementFromPoint(pos.x, pos.y) : null;
    const next = thumbOf(under);
    if (next !== thumb) {
      if (visible && !still && thumb?.isConnected) stick(thumb, from);
      if (next && !still) renderer?.prepare(next);
      thumb = next;
    }

    if (tail) {
      tail.time += dt;
      if (tail.time > o.snapMs) tail = null;
    }

    renderer?.begin();
    borders.begin();
    // The newest goo fills the circle, and goes last: the circle is on top
    const newest = goos.findLast((goo) => !goo.snap);
    const filler = o.circle === 'image' && newest && rendererOf(newest).drawCircle ? newest : null;
    const order = goos.filter((goo) => goo !== filler);
    if (filler) order.push(filler);
    let drawn = false;
    for (const goo of order) {
      if (!goo.snap) drawn = drawNeck(goo, dt, goo === filler);
      if (goo.snap) drawStump(goo, dt);
    }
    const wanted = wantedContrast(under);
    if (drawn) {
      filledBy = rendererOf(filler);
    } else if (filledBy) {
      // Let go: back to the colour, and soon if that does not show here
      tint = mix(tint, 0, ease(dt, wanted && thumb ? 40 : o.snapMs / 2));
      if (tint < 0.01) {
        tint = 0;
        filledBy = null;
      }
    }
    const targetContrast = filledBy ? 0 : wanted;
    contrast = still ? targetContrast : mix(contrast, targetContrast, ease(dt, 60));
    if (Math.abs(targetContrast - contrast) < 0.01) contrast = targetContrast;
    drawCircle(drawn);

    const settled =
      !tail &&
      !filledBy &&
      contrast === targetContrast &&
      !goos.length && // the image under it may still be moving
      Math.hypot(mouse.x - pos.x, mouse.y - pos.y) < 0.1 &&
      Math.abs(targetScale - scale) < 0.005;
    rafId = settled ? 0 : requestAnimationFrame(tick);
    if (settled) lastTime = 0;
  }

  function start() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function hide() {
    visible = false;
    start();
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    // A dialog sits above everything and keeps the normal cursor
    if (event.target instanceof Element && event.target.closest('dialog')) {
      hide();
      return;
    }
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    if (!visible) {
      visible = true;
      Object.assign(pos, mouse);
      thumb = thumbOf(document.elementFromPoint(pos.x, pos.y));
      root.classList.add('has-gooey-cursor'); // only now, so there is always a cursor
    }
    const link = event.target instanceof Element ? event.target.closest(o.links) : null;
    // Not on a thumbnail or its own title, or the goo would swell right as it forms
    overLink = !!link && !link.closest(o.targets) && !link.querySelector(o.targets);
    start();
  }, { passive: true, signal });

  root.addEventListener('pointerleave', hide, { signal });
  window.addEventListener('blur', hide, { signal });
  // The page can move under a still mouse
  window.addEventListener('scroll', start, { passive: true, capture: true, signal });
  window.addEventListener('resize', start, { signal });
  // So can the colour under it
  window.addEventListener('transitionend', start, { signal });
  // The click may have opened a dialog, or changed what is on the page
  window.addEventListener('click', () => {
    if (document.querySelector('dialog[open]')) hide();
    else start();
  }, { signal });

  function update(changes) {
    Object.assign(o, changes);
    start();
  }

  function destroy() {
    listeners.abort();
    cancelAnimationFrame(rafId);
    renderer?.destroy();
    svg.remove();
    contrastSvg.remove();
    root.classList.remove('has-gooey-cursor');
  }

  return Object.assign(destroy, { update });
}
