import { createGooeyCursor } from '../src/cursor.js';

// ?renderer=svg in the address shows the light version
const renderer = new URLSearchParams(location.search).get('renderer') === 'svg' ? 'svg' : 'webgl';
document.querySelector(`[data-renderer="${renderer}"]`).setAttribute('aria-current', 'true');

createGooeyCursor({
  renderer,
  targets: '[data-goo]',
  describe(el) {
    const caption = el.querySelector('.caption');
    // The same gradient as .caption in demo.css
    return caption ? { shade: { el: caption, alphas: [0.9, 0.6, 0.1], stops: [0.45, 1], fades: true } } : {};
  },
});
