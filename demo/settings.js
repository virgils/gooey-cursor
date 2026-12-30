// The settings panel of the demo. Only for trying things out: the cursor itself
// does not need it.
import { DEFAULTS } from '../src/cursor.js';

const webglOnly = true;

const GROUPS = {
  Version: [
    { name: 'renderer', label: 'Drawn with', toggle: { webgl: 'WebGL', svg: 'SVG' },
      info: 'WebGL pulls the pixels of the image along. SVG is lighter, with goo in one flat colour.' },
  ],
  Circle: [
    { name: 'radius', label: 'Radius', min: 4, max: 40, unit: 'px',
      info: 'Size of the circle, from its centre to its edge. The neck of goo scales with it.' },
    { name: 'linkScale', label: 'Growth over links', min: 1, max: 3, step: 0.1, unit: '×',
      info: 'How much bigger the circle gets over links and buttons. 1 is no growth.' },
    { name: 'color', label: 'Colour', type: 'color',
      info: 'Colour of the circle, and of the goo where it does not show the image.' },
    { name: 'circle', label: 'Filled with', choices: { image: 'Image or border', color: 'Colour' },
      info: 'What the circle shows while goo is stuck to it: the image or border running on into it, or its own colour. In SVG only a border does that.' },
    { name: 'contrast', label: 'Contrast', choices: { invert: 'Invert', switch: 'Switch colour', none: 'Off' },
      info: 'Keeps the circle visible. Invert always inverts what is under it. Switch colour turns it dark or white over its own colour, as on the green button. Both wait while goo is stuck.' },
  ],
  Goo: [
    { name: 'release', label: 'Snaps at', min: 50, max: 240, unit: 'px',
      info: 'How far the circle can get from the image before the goo snaps.' },
    { name: 'pull', label: 'Image pulled out', min: 0, max: 100, unit: 'px', webglOnly,
      info: 'How much of the image is pulled out of its frame, at most. Never more than 0.6 of the inward bend, or the image would fold over itself.' },
    { name: 'pullDepth', label: 'Bend, inwards', min: 10, max: 200, unit: 'px', webglOnly,
      info: 'How far into the image the stretching reaches, measured from the edge.' },
    { name: 'pullWidth', label: 'Bend, sideways', min: 10, max: 200, unit: 'px', webglOnly,
      info: 'How far the edge of the image bends to either side of the goo.' },
  ],
  Motion: [
    { name: 'followMs', label: 'Circle trails', min: 0, max: 300, unit: 'ms',
      info: 'How far the circle lags behind the mouse. 0 sticks to it, higher is slower.' },
    { name: 'slideMs', label: 'Foot trails', min: 0, max: 800, unit: 'ms',
      info: 'How slowly the goo slides along the edge after the circle. Higher makes the neck lean more.' },
    { name: 'snapMs', label: 'Snap and wobble', min: 100, max: 1500, step: 10, unit: 'ms',
      info: 'How long the goo takes to spring back and the circle to wobble after a snap.' },
  ],
};
const FIELDS = Object.values(GROUPS).flat();

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function makeToggle(name, options) {
  return make('div', { className: 'toggle' }, ...Object.entries(options).map(([value, text]) => (
    make('label', {}, make('input', { type: 'radio', name, value, autocomplete: 'off' }), make('span', {}, text))
  )));
}

function makeField({ name, label, min, max, step = 1, type = 'range', choices, toggle, info }) {
  const id = `setting-${name}`;
  const tip = make('span', { id: `${id}-info`, className: 'tip' }, info);
  tip.setAttribute('role', 'tooltip');
  if (toggle) {
    const group = makeToggle(name, toggle);
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', label);
    group.setAttribute('aria-describedby', tip.id);
    return make('div', { className: 'field field--toggle' }, group, tip);
  }
  const control = choices
    ? make('select', {}, ...Object.entries(choices).map(([value, text]) => make('option', { value }, text)))
    : make('input', type === 'range' ? { type, min, max, step } : { type });
  // Or the browser puts back old values on a reload
  Object.assign(control, { id, name, autocomplete: 'off' });
  control.setAttribute('aria-describedby', tip.id);
  const heading = make('label', { htmlFor: id }, label);
  return make('div', { className: 'field' }, heading, make('output', { htmlFor: id }), control, tip);
}

// The explanation of a setting shows while the mouse rests anywhere on its row, or
// its control has focus (keyboard and touch). One at a time, and placed by hand,
// because the panel scrolls and would cut it off.
function addTooltips(form) {
  const DELAY = 350; // so nothing flashes by on the way to a setting
  let open = null;
  let closedAt = -Infinity;
  let timer = 0;

  function hide() {
    clearTimeout(timer);
    if (!open) return;
    open.classList.remove('tip--open');
    open = null;
    closedAt = performance.now();
  }

  function show(row) {
    hide();
    open = row.querySelector('.tip');
    open.classList.add('tip--open');
    const at = row.getBoundingClientRect();
    const { width, height } = open.getBoundingClientRect();
    const beside = form.getBoundingClientRect().right + 8;
    const hasRoom = beside + width < innerWidth - 8;
    const below = at.bottom + 8;
    const fits = below + height < innerHeight - 8;
    // Right of the panel, or above or below the row where there is no room
    const x = hasRoom ? beside : Math.min(at.left, innerWidth - width - 8);
    const y = hasRoom ? Math.min(at.top - 8, innerHeight - height - 8) : fits ? below : at.top - height - 8;
    open.style.left = `${Math.max(8, x)}px`;
    open.style.top = `${Math.max(8, y)}px`;
  }

  const rowOf = (el) => el?.closest?.('.field');

  form.addEventListener('pointerover', ({ target, relatedTarget, pointerType }) => {
    const row = rowOf(target);
    if (!row || row === rowOf(relatedTarget) || pointerType === 'touch') return;
    clearTimeout(timer);
    // No wait from one setting to the next
    if (open || performance.now() - closedAt < DELAY) show(row);
    else timer = setTimeout(show, DELAY, row);
  });
  form.addEventListener('pointerout', ({ target, relatedTarget, pointerType }) => {
    const row = rowOf(target);
    if (row && row !== rowOf(relatedTarget) && pointerType !== 'touch') hide();
  });
  form.addEventListener('focusin', ({ target }) => {
    const row = rowOf(target);
    if (row) show(row);
  });
  form.addEventListener('focusout', hide);
  window.addEventListener('scroll', hide, { passive: true, capture: true });
  window.addEventListener('keydown', ({ key }) => key === 'Escape' && hide());
}

// Fills `form` with the settings, starting from `initial`. `onChange` gets all
// values, and the name of the one that changed (none after a reset or preset).
// Returns the values, and `load(preset)` to replace them.
export function createSettings(form, initial, onChange) {
  const snippet = make('pre', { tabIndex: 0 });
  snippet.setAttribute('aria-label', 'Code for these settings');
  const copy = make('button', { type: 'button' }, 'Copy code');
  const reset = make('button', { type: 'reset' }, 'Reset');
  const status = make('p', { className: 'status' });
  status.setAttribute('role', 'status');

  for (const [title, fields] of Object.entries(GROUPS)) {
    const legend = make('legend', {}, title);
    if (title === 'Version') legend.className = 'unseen'; // the toggle speaks for itself
    form.append(make('fieldset', {}, legend, ...fields.map(makeField)));
  }
  form.append(snippet, make('div', { className: 'buttons' }, copy, reset, status));

  let values = Object.fromEntries(FIELDS.map(({ name }) => [name, initial[name] ?? DEFAULTS[name]]));

  // Only what differs from the defaults, and does something in this version
  function code() {
    const lines = FIELDS
      .filter((field) => values[field.name] !== DEFAULTS[field.name])
      .filter((field) => !(field.webglOnly && values.renderer === 'svg'))
      .map(({ name }) => `  ${name}: ${typeof values[name] === 'number' ? values[name] : `'${values[name]}'`},\n`);
    return lines.length ? `createGooeyCursor({\n${lines.join('')}});` : 'createGooeyCursor();';
  }

  function show() {
    for (const field of FIELDS) {
      const control = form.elements[field.name];
      const value = values[field.name];
      control.value = value;
      if (field.toggle) continue;
      if (field.max) {
        control.style.setProperty('--filled', `${((value - field.min) / (field.max - field.min)) * 100}%`);
      }
      const row = control.closest('.field');
      row.hidden = !!field.webglOnly && values.renderer === 'svg';
      row.querySelector('output').value = field.unit ? `${value} ${field.unit}` : '';
    }
    snippet.textContent = code();
    status.textContent = '';
  }

  function load(preset) {
    values = Object.fromEntries(FIELDS.map(({ name }) => [name, preset[name] ?? DEFAULTS[name]]));
    show();
    onChange({ ...values });
  }

  form.addEventListener('input', ({ target }) => {
    const { name } = target;
    values = { ...values, [name]: typeof DEFAULTS[name] === 'number' ? Number(target.value) : target.value };
    show();
    onChange({ ...values }, name);
  });

  form.addEventListener('submit', (event) => event.preventDefault());

  form.addEventListener('reset', (event) => {
    event.preventDefault();
    load({});
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(snippet.textContent);
      status.textContent = 'Copied.';
    } catch {
      getSelection().selectAllChildren(snippet);
      status.textContent = 'The browser blocked copying. The code is selected: copy it by hand.';
    }
    status.scrollIntoView({ block: 'nearest' }); // the panel itself can scroll
  });

  addTooltips(form);
  show();
  return {
    values: { ...values },
    load(preset, name) {
      load(preset);
      status.textContent = `${name} loaded.`;
      form.scrollTop = form.scrollHeight; // to the code, if the panel is cut off
    },
  };
}
