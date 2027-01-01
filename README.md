# Gooey cursor

[![The circle leaves an image and pulls its pixels out in a neck of goo, which then snaps](https://raw.githubusercontent.com/virgils/gooey-cursor/main/media/gooey-cursor-elements.gif)](https://gooey-cursor.virgilspruit.workers.dev/)

A circle that replaces the mouse cursor and inverts what is under it. When it leaves an image it stays stuck to the edge and pulls the image's own pixels out of the frame. The neck of goo gets thinner as it stretches, runs on into the circle, and snaps once the circle is far enough away.

There is also a lightweight SVG version, with goo in one flat colour. See [Two versions](#two-versions).

Plain JavaScript, SVG and WebGL 2. No dependencies and no build step; Vite is only there to serve the demo.

## Demo

**[Try it online](https://gooey-cursor.virgilspruit.workers.dev/)**, with a mouse: touch screens keep their normal behaviour. Or run it yourself:

```bash
npm install
npm run dev
```

The panel next to the images changes the settings while you try them, and copies the code for them. Further down are presets to start from: click one to load it into the panel.

[![The presets Ink, Soap bubble and Needle, each with its own goo](https://raw.githubusercontent.com/virgils/gooey-cursor/main/media/gooey-cursor-buttons.gif)](https://gooey-cursor.virgilspruit.workers.dev/)

## Use

```bash
npm install gooey-cursor
```

```html
<a data-goo href="/work"><img src="photo.jpg" alt=""></a>
```

```js
import { createGooeyCursor } from 'gooey-cursor';
import 'gooey-cursor/style.css';

const destroy = createGooeyCursor({ color: '#55b29f' });
```

This needs a bundler that takes CSS imports, such as Vite. TypeScript types are included.

Without a bundler, copy `src/` into your project:

```html
<link rel="stylesheet" href="/src/gooey-cursor.css">

<a data-goo href="/work"><img src="photo.jpg" alt=""></a>

<script type="module">
  import { createGooeyCursor } from '/src/cursor.js';

  const destroy = createGooeyCursor({ color: '#55b29f' });
</script>
```

Call it once, when `<body>` exists. It returns a function that removes the cursor again. That function also has an `update`, to change options on the go: `destroy.update({ radius: 16 })`. For another `renderer` or `color`, remove the cursor and create a new one. Thumbnails added to the page later work by themselves.

Each target is a box with an `<img>` inside, or the `<img>` itself. A `<video>` in the same box is used while it is visible. Without an image the goo is plain.

### Only a border

```html
<button data-goo style="border: 1px solid; background: none">Contact</button>
```

If a target is nothing but a border, only that line turns to goo: it is pulled out along the neck and around the circle. This works by itself, in both versions, for a box with:

- the same `solid` border on all sides, of any width or colour;
- no background of its own, also not on hover;
- no `<img>` or `<video>` inside.

The real border is painted over where the line leaves it, in the colour of the page behind it. Over a background image or gradient that is not possible, and the border stays closed there.

## React

```jsx
import { GooeyCursor } from 'gooey-cursor/react';
import 'gooey-cursor/style.css';

export function App() {
  return (
    <>
      <GooeyCursor radius={16} circle="image" />
      <a data-goo href="/work"><img src="photo.jpg" alt="" /></a>
    </>
  );
}
```

Put it in the app once, on its own as above or around the app: `<GooeyCursor><App /></GooeyCursor>`. Either way there is one cursor for the whole page, and `data-goo` marks the images. The props are the [options](#options) below, and changing them works live. Needs React 18 or newer.

## Two versions

```js
createGooeyCursor(); // WebGL: the goo is made of the image
createGooeyCursor({ renderer: 'svg' }); // SVG: plain goo in the cursor's colour
```

| | `'webgl'` (default) | `'svg'` |
| --- | --- | --- |
| Goo | The image's own pixels, up into the circle | One flat colour |
| The image itself | Bends towards the cursor | Stays as it is |
| A box with only a border | The line is pulled out | The same |
| Loads | Everything | Skips `goo-gl.js`, about a third of the code |
| Images from another domain | Need CORS | Always fine |

With WebGL the circle fills with the image as well. The goo can also melt into the colour instead:

```js
createGooeyCursor({ circle: 'color' });
```

The movement, the stretching and the snap are the same in both. The SVG version needs no `describe` for `depth` or `shade`, and ignores `pull`, `pullDepth` and `pullWidth`.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `renderer` | `'webgl'` | `'webgl'` or `'svg'`, see above |
| `targets` | `'[data-goo]'` | Selector for the thumbnails |
| `links` | `'a, button'` | What the circle grows over |
| `color` | `'#55b29f'` | Any CSS colour |
| `circle` | `'image'` | `'image'` lets the image run on into the whole circle while the goo is stuck; it fades back to `color` after the snap. `'color'` keeps the circle in `color`, and the goo melts into it. For images WebGL only; a border runs on around the circle in both versions |
| `contrast` | `'invert'` | Keeps the circle visible: `'invert'` always inverts what is under it, `'switch'` turns it dark or white over a background in its own colour, `'none'` does nothing. Both wait while goo is stuck, so the circle matches it |
| `radius` | `10` | Size of the circle in px; the neck scales with it |
| `linkScale` | `1.4` | How much it grows over links |
| `release` | `72` | Distance in px at which the goo snaps |
| `followMs` | `28` | How far the circle trails the mouse |
| `slideMs` | `140` | How far the foot of the goo trails along the edge |
| `snapMs` | `480` | Length of the snap and wobble |
| `pull` | `38` | How many px of the image get pulled out, at most |
| `pullDepth` | `72` | How far into the image it bends |
| `pullWidth` | `56` | How far to either side of the goo it bends |
| `describe` | `() => ({})` | Extra facts about one thumbnail, see below |

### `describe(el)`

Only needed when a thumbnail is more than a bare image. It gets the target element and returns any of these:

- `frame`: the element whose edges count, if that is not the target itself.
- `covers`: a list of sticky headers that can lie over the top of the thumbnail. The goo then sticks to their bottom edge.
- `depth`: a smaller `pullDepth` for this one. Use it to keep the bending away from text or buttons on the image.
- `shade`: a dark gradient over the image, so the goo gets it too:
  - `el`: the element with the gradient. Its live opacity is followed.
  - `alphas`: the darkness at the bottom, middle and top, such as `[0.9, 0.6, 0.1]`.
  - `stops`: where the middle and top ones are, from 0 to 1, such as `[0.45, 1]`.
  - `fades`: `true` if the gradient and its text fade out when the mouse leaves.

There is an example in `demo/demo.js`.

## Good to know

- **Touch screens** keep their normal behaviour: nothing is added.
- **Reduced motion**: people with that setting get the circle, without goo.
- **No WebGL 2**: the SVG version is used instead.
- **Dialogs** (`<dialog>` opened with `showModal()`) keep the normal cursor.
- **Images from another domain** need CORS headers and a `crossorigin` attribute. Otherwise the goo is plain green.
- **What the WebGL goo copies**: `object-fit: cover` or `fill`, `object-position`, scaling, opacity and `grayscale()`. Other filters, `contain`, rotation and text on the image are not copied.
- **The page background** is read once, at the start, and must be one flat colour if thumbnails are see-through.
- **`contrast: 'invert'`** needs a page with a background colour, and hardly shows on mid-grey.

## Licence

[MIT](LICENSE)
