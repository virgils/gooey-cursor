# Gooey cursor

A green circle that replaces the mouse cursor. When it leaves an image it stays stuck to the edge and pulls the image's own pixels out of the frame. The neck of goo gets thinner as it stretches, melts into green near the circle, and snaps once the circle is far enough away.

There is also a lightweight SVG version, with goo in one flat colour. See [Two versions](#two-versions).

Plain JavaScript, SVG and WebGL 2. No dependencies and no build step; Vite is only there to serve the demo.

## Demo

```bash
npm install
npm run dev
```

## Use

Copy `src/` into your project, or install this folder as a package.

```html
<link rel="stylesheet" href="/src/gooey-cursor.css">

<a data-goo href="/work"><img src="photo.jpg" alt=""></a>

<script type="module">
  import { createGooeyCursor } from '/src/cursor.js';

  const destroy = createGooeyCursor({ color: '#55b29f' });
</script>
```

Call it once, when `<body>` exists. It returns a function that removes the cursor again. Thumbnails added to the page later work by themselves.

Each target is a box with an `<img>` inside, or the `<img>` itself. A `<video>` in the same box is used while it is visible. Without an image the goo is plain.

## Two versions

```js
createGooeyCursor(); // WebGL: the goo is made of the image
createGooeyCursor({ renderer: 'svg' }); // SVG: plain goo in the cursor's colour
```

| | `'webgl'` (default) | `'svg'` |
| --- | --- | --- |
| Goo | The image's own pixels, melting into the colour | One flat colour |
| The image itself | Bends towards the cursor | Stays as it is |
| Loads | Everything | Skips `goo-gl.js`, about 40% of the code |
| Images from another domain | Need CORS | Always fine |

The movement, the stretching and the snap are the same in both. The SVG version needs no `describe` for `depth` or `shade`, and ignores `pull`, `pullDepth` and `pullWidth`.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `renderer` | `'webgl'` | `'webgl'` or `'svg'`, see above |
| `targets` | `'[data-goo]'` | Selector for the thumbnails |
| `links` | `'a, button'` | What the circle grows over |
| `color` | `'#55b29f'` | Any CSS colour |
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
