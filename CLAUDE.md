# Gooey cursor

A circle replaces the mouse cursor. Leaving a thumbnail pulls the image's own pixels out of its frame, in a neck of goo that thins and then snaps. See README.md for options and usage; this file is how it works inside.

Vanilla ES modules, no runtime dependencies, no build. `npm run dev` serves the demo (`index.html`). There are no automated tests.

## Files

- `src/cursor.js`: input, state, the frame loop and the shape of the goo. Exports `createGooeyCursor(options)` and `DEFAULTS`.
- `src/outline.js`: the edge goo sticks to, as one line with places in px along it. One straight side, or all the way round a box with round corners.
- `src/contrast.js`: whether the circle is over its own colour, and what to use instead.
- `src/goo-gl.js`: WebGL 2 drawing, the default. Gets curves from `cursor.js`, knows nothing about the mouse.
- `src/goo-svg.js`: the lightweight drawing (`renderer: 'svg'`), flat colour only. Also the fallback without WebGL 2.
- `src/goo-border.js`: the goo of a box that is only a border, in SVG for both versions. Also decides which boxes those are.
- `src/react.js`: the same cursor as a React component, `gooey-cursor/react`, with its types in `react.d.ts`. The only file that imports React, an optional peer dependency.
- `src/cursor.d.ts`: the types, written by hand. Change them along with the options in `DEFAULTS`.
- `src/gooey-cursor.css`: the overlays, and hiding the real cursor.
- `demo/`: demo page styles, script and artwork.

## The two renderers

Both have `prepare(el)`, `begin()`, `draw(goo)` and `destroy()`; the WebGL one also has its `canvas`. `cursor.js` calls them without knowing which it has, so a change to the neck's shape belongs in `cursor.js` and works for both. The WebGL one also has `drawCircle()`, for `circle: 'image'`. `goo-svg.js` only uses `sides`, `ends` and `outline` from `draw()`.

`goo-border.js` is a third one, always there next to either. `rendererOf(goo)` picks it for goo with a `border` (its width in px, decided in `stick()`). The outline then runs through the middle of the border, so the neck's curves are the line itself. The real border is still there, so `draw()` first paints over the part between `ends` in the colour behind it. `filledBy` is the renderer the circle is filled by; for a border that is a line around it, over an SVG circle that fades out with `tint`.

`goo-gl.js` is imported dynamically, so the SVG version never loads it. Do not import it at the top of a file. Until it is there `renderer` is `null` and there is no goo yet.

## How a frame works

Fixed overlays that ignore the mouse: a WebGL canvas for the goo, and above it an SVG with the circle and its tail. In SVG mode there is no canvas, and the goo is in the SVG too. A second SVG on top has a copy of the circle for `contrast`, faded in over its own colour (`'switch'`) or always, with a blend mode (`'invert'`). It is out while goo is stuck, as the circle has to match the neck.

`tick()` runs only while something moves, and stops when all is settled. Mouse, scroll, resize and click events restart it. Each frame:

1. `pos` eases towards `mouse`.
2. `elementFromPoint(pos)` finds the thumbnail under the circle. It uses the circle's position, not the mouse's, so the goo starts where the circle is.
3. If the circle left a thumbnail, `stick()` works out which edge it crossed (on a round outline there is only one) and adds a goo. Entering only uploads the texture.
4. Each goo is drawn by `drawNeck()`, or by `drawStump()` once it has snapped.
5. `drawCircle()` draws the circle, plus the tail springing back after a snap.

Several goos can exist at once, for example one stuck and one shrinking.

## The neck

Two cubic curves, one per side, from the circle to the edge. They leave along the circle's tangent and arrive flat along the edge. `stretch` (0 to 1) narrows both ends. `near` (0 to 1) fades the effect in over the first radius, so nothing pops at the edge. `foot` is where the goo is stuck; it slides after the circle, which makes the neck lean.

Corners of at least 1.5 × `radius` are round: the goo has no `side` and slides on around them. With smaller, unequal or partly covered corners it sticks to one straight side. On a bend `slideTime()` makes the foot hurry, so the neck does not cut through the thumbnail.

It snaps when longer than `release`, past a corner that is not round, or back on the thumbnail.

## The image (WebGL only)

`draw()` makes two meshes. Every vertex has a screen `position` and a `source`: the screen point in the undistorted thumbnail whose pixel it shows. The shader turns `source` into a texture coordinate.

- Inner mesh: over the thumbnail, `depth` px inwards. Bends the picture towards the edge.
- Neck mesh: between the two curves. Shows what was pulled out, and melts into the colour near the circle.

Both use the same `pullAt()` at the edge, so they join without a seam. On a round edge they also overlap by half a pixel. Keep that when changing either.

With `circle: 'image'` the circle is a mesh too, and the SVG circle is hidden while `filledBy` is the WebGL renderer. `tint` (0 to 1) says how far it has gone from the colour to the image. The newest stuck goo passes the circle to `draw()` as `ball`, because it goes between the inner mesh and the neck. `filling` keeps its sources, which join the neck's at the tip, so `drawCircle()` can go on drawing it after the snap while `tint` fades.

The meshes lie over the real DOM image, so `matchLook()` copies its current look every frame (position, scale, opacity, grayscale, video, gradient). If the inner patch shows up as a visible rectangle, something about the look is not copied: add it there.

## Pitfalls

- `pull` must stay at or below 0.6 × `depth`, or the image folds over itself. `pullFor()` enforces this.
- `elementFromPoint` and `getBoundingClientRect` can disagree by a fraction of a pixel. `drawNeck()` therefore waits a frame when the circle is up to 2px short of the edge. Without that, goo sometimes never appears.
- Inside a `<dialog>` the cursor is inherited from `<html>`, so the CSS resets it explicitly.
- The real cursor is only hidden on the first mouse move, so there is always a cursor.
- A dialog opened with `showModal()` is above any z-index, so the circle cannot show there. It hides instead.
- Cross-origin images without CORS throw on upload. `prepare()` catches that and the goo becomes plain.
- The circle must not grow over a thumbnail's own link or title, or the goo swells as it forms.
- `describe()` runs several times per frame: no heavy work in it.

## Checking a change

Look at it in a browser with a real mouse, in both versions (`?renderer=svg` in the demo), with `?circle=color`, and with both kinds of `contrast`. Leave through all four edges, near corners, diagonally, fast and slowly, and while scrolling. Go back on while stuck. Try the captioned card, the one without an image, the one with only a border and both pills, also going around its ends, and check that the canvas is empty after a snap.
