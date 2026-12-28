import { createGooeyCursor } from '../src/cursor.js';
import { createSettings } from './settings.js';

// ?renderer=svg in the address shows the light version, ?circle=color keeps the image out of the circle
const params = new URLSearchParams(location.search);
const renderer = params.get('renderer') === 'svg' ? 'svg' : 'webgl';
const circle = params.get('circle') === 'color' ? 'color' : 'image';

function describe(el) {
  const caption = el.querySelector('.caption');
  // The same gradient as .caption in demo.css
  return caption ? { shade: { el: caption, alphas: [0.9, 0.6, 0.1], stops: [0.45, 1], fades: true } } : {};
}

let cursor;
let current;
let timer = 0;

function restart() {
  clearTimeout(timer);
  timer = 0;
  cursor?.();
  cursor = createGooeyCursor({ ...current, targets: '[data-goo]', describe });
}

current = createSettings(document.querySelector('.settings'), { renderer, circle }, (values) => {
  const { color, renderer: drawnWith, ...live } = values;
  const mustRestart = color !== current.color || drawnWith !== current.renderer;
  current = values;
  cursor.update(live);
  // A colour picker fires all the time while dragging: wait until it pauses
  if (mustRestart) {
    clearTimeout(timer);
    timer = setTimeout(restart, 120);
  }
});
restart();
