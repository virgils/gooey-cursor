// Draws the goo for cursor.js: a mesh with the thumbnail's own image on it, so
// the picture is pulled out of its frame. Every corner of the mesh has a place
// on the screen and a source, the spot in the thumbnail whose pixel it shows.

const ROWS = 28; // along the neck
const INNER_ROWS = 16; // inside the thumbnail
const COLS = 24;
const GREEN_FROM = 0.6; // how far up the neck it starts to melt into green
const GREEN_FULL = 0.88;

const VERTEX = `#version 300 es
in vec2 position;
in vec2 source;
in float green;
uniform vec2 view;
out vec2 vSource;
out float vGreen;
void main() {
  vSource = source;
  vGreen = green;
  gl_Position = vec4(position / view * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vSource;
in float vGreen;
uniform sampler2D image;
uniform sampler2D video;
uniform vec4 imageBox; // left, top, width, height on the screen
uniform vec4 videoBox;
uniform float videoOpacity;
uniform float gray;
uniform vec2 shadeSpan; // bottom and height of the dark gradient
uniform vec3 shadeAlpha; // its three stops
uniform vec2 shadeStops; // where the second and third stop are
uniform float opacity;
uniform vec3 page;
uniform vec3 accent;
uniform float alpha;
uniform bool plain; // no usable image: green goo
out vec4 color;
void main() {
  vec3 c = texture(image, (vSource - imageBox.xy) / imageBox.zw, -0.5).rgb;
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), gray);
  if (videoOpacity > 0.0) {
    c = mix(c, texture(video, (vSource - videoBox.xy) / videoBox.zw).rgb, videoOpacity);
  }
  float up = clamp((shadeSpan.x - vSource.y) / shadeSpan.y, 0.0, 1.0);
  float shade = up < shadeStops.x
    ? mix(shadeAlpha.x, shadeAlpha.y, up / shadeStops.x)
    : mix(shadeAlpha.y, shadeAlpha.z, min((up - shadeStops.x) / (shadeStops.y - shadeStops.x), 1.0));
  c = mix(c, vec3(20, 20, 23) / 255.0, shade);
  c = mix(page, c, opacity);
  c = mix(c, accent, vGreen);
  if (plain) c = accent;
  color = vec4(c * alpha, alpha);
}`;

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// Any CSS colour as [r, g, b] from 0 to 1
function rgb(css) {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff'; // under a page without a background
  context.fillRect(0, 0, 1, 1);
  context.fillStyle = css;
  context.fillRect(0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255);
}

function bezier([p0, p1, p2, p3], t) {
  const u = 1 - t;
  const at = (i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
  return [at(0), at(1)];
}

// Where the whole picture would be on the screen, `object-fit: cover` included
function pictureBox(el, width, height) {
  const box = el.getBoundingClientRect();
  const [x, y] = getComputedStyle(el).objectPosition.split(' ').map((n) => parseFloat(n) / 100);
  const cover = getComputedStyle(el).objectFit === 'cover';
  const scale = Math.max(box.width / width, box.height / height);
  const w = cover ? width * scale : box.width;
  const h = cover ? height * scale : box.height;
  return [box.left + (box.width - w) * x, box.top + (box.height - h) * y, w, h];
}

// Returns null without WebGL 2: then cursor.js uses goo-svg.js
export function createGooRenderer(accentCss) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  canvas.className = 'gooey-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i += 1) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  gl.uniform1i(uniforms.image, 0);
  gl.uniform1i(uniforms.video, 1);
  gl.uniform3fv(uniforms.accent, rgb(accentCss));
  gl.uniform3fv(uniforms.page, rgb(getComputedStyle(document.body).backgroundColor));

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [['position', 2, 0], ['source', 2, 8], ['green', 1, 16]].forEach(([name, size, offset]) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 20, offset);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const textures = new WeakMap();
  let dirty = false;
  let filling = null; // the image in the circle, kept after the snap

  function createTexture(minFilter) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  function upload(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  const imageOf = (el) => (el.matches('img') ? el : el.querySelector('img'));

  // Called when the mouse enters, so the image is ready when it leaves. Returns
  // null if there is none, or it is from another site without CORS headers.
  function prepare(el) {
    const img = imageOf(el);
    if (!img?.complete || !img.naturalWidth) return null;
    gl.activeTexture(gl.TEXTURE0);
    const known = textures.get(img);
    if (known?.src !== img.currentSrc) {
      if (known?.texture) gl.deleteTexture(known.texture);
      let texture = createTexture(gl.LINEAR_MIPMAP_LINEAR);
      try {
        upload(img);
        gl.generateMipmap(gl.TEXTURE_2D);
      } catch {
        gl.deleteTexture(texture);
        texture = null;
      }
      textures.set(img, { src: img.currentSrc, texture });
    }
    const { texture } = textures.get(img);
    if (!texture) return null;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    return img;
  }

  // Copies how the thumbnail looks right now, halfway its hover effects or not.
  // Returns how visible the mesh may be inside the frame.
  function matchLook(el, img, shade) {
    gl.uniform4fv(uniforms.imageBox, pictureBox(img, img.naturalWidth, img.naturalHeight));
    const gray = getComputedStyle(img).filter.match(/grayscale\(([\d.]+)\)/);
    gl.uniform1f(uniforms.gray, gray ? Number(gray[1]) : 0);

    const video = el.querySelector('video');
    let videoOpacity = video?.readyState >= 2 ? Number(getComputedStyle(video).opacity) : 0;
    gl.activeTexture(gl.TEXTURE1);
    if (videoOpacity > 0) {
      if (!textures.has(video)) textures.set(video, createTexture(gl.LINEAR));
      gl.bindTexture(gl.TEXTURE_2D, textures.get(video));
      try {
        upload(video);
        gl.uniform4fv(uniforms.videoBox, pictureBox(video, video.videoWidth, video.videoHeight));
      } catch {
        videoOpacity = 0; // from another site: show the still
      }
    }
    gl.uniform1f(uniforms.videoOpacity, videoOpacity);

    // The dark gradient over the image, if `describe` names one
    const strength = shade?.el ? Number(getComputedStyle(shade.el).opacity) : 0;
    const box = (shade?.el ?? el).getBoundingClientRect();
    gl.uniform2f(uniforms.shadeSpan, box.bottom, box.height);
    gl.uniform3fv(uniforms.shadeAlpha, (shade?.alphas ?? [0, 0, 0]).map((a) => a * strength));
    gl.uniform2fv(uniforms.shadeStops, shade?.stops ?? [0.5, 1]);

    let opacity = 1;
    for (let node = img; node && node !== document.body; node = node.parentElement) {
      opacity *= Number(getComputedStyle(node).opacity);
    }
    gl.uniform1f(uniforms.opacity, opacity);
    // The mesh has no text on it, so it waits for text that fades out
    return shade?.fades ? 1 - strength : 1;
  }

  function drawGrid(rows, vertex) {
    const data = [];
    for (let i = 0; i < rows; i += 1) {
      for (let j = 0; j < COLS; j += 1) {
        const a = vertex(i / rows, j / COLS);
        const b = vertex(i / rows, (j + 1) / COLS);
        const c = vertex((i + 1) / rows, j / COLS);
        const d = vertex((i + 1) / rows, (j + 1) / COLS);
        data.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
    }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 5);
  }

  function clear() {
    if (!dirty) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    dirty = false;
  }

  function begin() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform2f(uniforms.view, canvas.clientWidth, canvas.clientHeight);
    clear();
  }

  // `sides` are two curves from the tip of the goo to the edge, `outline` that
  // edge. `foot`, `ends` (of the two curves) and `reach` are places along it: the
  // picture moves within `reach`, which is wider than the goo. `pull` is how deep
  // into the picture the pixels at the edge come from, `depth` how far in the
  // picture is stretched at all.
  // `ball` is the circle, if the image runs on into it.
  function draw({ el, sides, ends, outline, foot, pull, depth, reach, spread, melt, shade, ball }) {
    const img = prepare(el);
    dirty = true;
    gl.uniform1i(uniforms.plain, img ? 0 : 1);
    const innerAlpha = img ? matchLook(el, img, shade) : 0;
    const { x: footX, y: footY, nx, ny } = outline.at(foot);
    const [a, b] = sides;

    // Most pull at the foot, fading out to where the picture stays still
    const pullAt = (s) => {
      const q = Math.min(Math.abs(s - foot) / spread, 1);
      return Math.min(pull * (1 - q * q) ** 2, outline.depthAt(s, depth) * 0.6);
    };
    // The spot `inward` px in from the edge
    const inside = (s, inward) => {
      const at = outline.at(s);
      return [at.x - at.nx * inward, at.y - at.ny * inward];
    };
    const heightOf = (p) => (p[0] - footX) * nx + (p[1] - footY) * ny;
    const top = Math.max(heightOf([(a[0][0] + b[0][0]) / 2, (a[0][1] + b[0][1]) / 2]), 0.01);

    // How high the picture reaches: up to the tip, or to the far side of the circle
    const far = ball ? Math.max(heightOf([ball.x, ball.y]) + ball.r, top) : top;
    if (ball) {
      const { axis, across, cos, sin, r } = ball;
      const box = el.getBoundingClientRect();
      const tip = top / far;
      filling = {
        el,
        shade,
        left: box.left,
        top: box.top,
        // The source for a spot in the circle, in radii from its centre. Meets
        // the neck's own sources where the two join.
        sourceAt(dx, dy) {
          const along = dx * axis[0] + dy * axis[1];
          const side = dx * across[0] + dy * across[1];
          const s = Math.min(Math.max(mix(ends[0], ends[1], 0.5 + side / (2 * sin)), reach[0]), reach[1]);
          const up = Math.min(Math.max(1 - ((1 - tip) * (along + 1)) / (cos + 1), 0), 1);
          return inside(s, pullAt(s) * (1 - up));
        },
      };
    }

    if (innerAlpha > 0.01) {
      gl.uniform1f(uniforms.alpha, innerAlpha);
      drawGrid(INNER_ROWS, (t, v) => {
        const s = mix(reach[0], reach[1], v);
        const inward = outline.depthAt(s, depth) * t;
        return [...inside(s, inward), ...inside(s, inward + pullAt(s) * smooth(1 - t)), 0];
      });
    }

    gl.uniform1f(uniforms.alpha, 1);
    if (ball) fillCircle(ball, melt);
    // Both meshes cut a curve into straight bits, but not the same: overlap them
    const overlap = outline.round ? 0.5 : 0;
    const straight = (v) => [mix(a[3][0], b[3][0], v), mix(a[3][1], b[3][1], v)];
    drawGrid(ROWS, (t, v) => {
      const pa = bezier(a, t);
      const pb = bezier(b, t);
      // Rows are straight at the tip, and take the shape of the edge towards it
      const spot = (w) => {
        const edge = inside(mix(ends[0], ends[1], w), overlap);
        const flat = straight(w);
        return [0, 1].map((i) => mix(pa[i], pb[i], w) + (edge[i] - flat[i]) * t ** 3);
      };
      const s = mix(ends[0], ends[1], v);
      const up = Math.min(Math.max(heightOf(spot(0.5)) / top, 0), 1);
      const from = pullAt(s) * (1 - (up * top) / far) + overlap * t ** 3;
      const green = melt * smooth(Math.min(Math.max((up - GREEN_FROM) / (GREEN_FULL - GREEN_FROM), 0), 1));
      return [...spot(v), ...inside(s, from), green];
    });

    // As far as it is still in the colour, the circle covers the neck
    if (ball && melt > 0.01) {
      gl.uniform1f(uniforms.alpha, melt);
      fillCircle(ball, melt);
    }
  }

  // The circle and its tail, with `filling` in it
  function fillCircle({ x, y, r, ux, uy, squash, tail }, green) {
    const box = filling.el.getBoundingClientRect();
    const movedX = box.left - filling.left; // by scrolling, since the snap
    const movedY = box.top - filling.top;
    const size = Math.max(r, 0.01);
    const vertex = (along, across, scaleX = 1, scaleY = 1) => {
      const [sx, sy] = filling.sourceAt((ux * along - uy * across) / size, (uy * along + ux * across) / size);
      const px = along * scaleX;
      const py = across * scaleY;
      return [x + ux * px - uy * py, y + uy * px + ux * py, sx + movedX, sy + movedY, green];
    };
    if (tail) {
      const [p0, p1, p2] = tail;
      drawGrid(INNER_ROWS, (t, v) => {
        const at = (i) => (1 - t) ** 2 * p0[i] + 2 * t * (1 - t) * p1[i] + t * t * p2[i];
        return vertex(at(0), at(1) * (2 * v - 1));
      });
    }
    drawGrid(ROWS, (t, v) => {
      const angle = Math.PI * t;
      return vertex(-Math.cos(angle) * r, Math.sin(angle) * r * (2 * v - 1), 1 + squash, 1 - squash);
    });
  }

  // The circle on its own, after the snap, with the image it left with
  function drawCircle(ball, green) {
    const { el, shade } = filling;
    const box = el.getBoundingClientRect();
    const img = box.width && box.height ? prepare(el) : null; // may be gone by now
    dirty = true;
    gl.uniform1i(uniforms.plain, img ? 0 : 1);
    if (img) matchLook(el, img, shade);
    gl.uniform1f(uniforms.alpha, 1);
    fillCircle(ball, green);
  }

  function destroy() {
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  return { canvas, prepare, begin, draw, drawCircle, destroy };
}
