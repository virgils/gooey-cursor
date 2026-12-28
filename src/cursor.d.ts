export interface GooeyCursorShade {
  /** The element with the gradient. Its live opacity is followed. */
  el: Element;
  /** The darkness at the bottom, middle and top. */
  alphas: [number, number, number];
  /** Where the middle and top ones are, from 0 to 1. */
  stops: [number, number];
  /** The gradient and its text fade out when the mouse leaves. */
  fades?: boolean;
}

export interface GooeyCursorDescription {
  /** The element whose edges count, if that is not the target itself. */
  frame?: Element;
  /** Sticky headers that can lie over the top of the thumbnail. */
  covers?: (Element | null | undefined)[];
  /** A smaller `pullDepth` for this thumbnail. */
  depth?: number;
  /** A dark gradient over the image. */
  shade?: GooeyCursorShade;
}

export interface GooeyCursorOptions {
  /** `'svg'` is lighter, with plain goo. Default `'webgl'`. */
  renderer?: 'webgl' | 'svg';
  /** Selector for the thumbnails. Default `'[data-goo]'`. */
  targets?: string;
  /** Selector for what the circle grows over. Default `'a, button'`. */
  links?: string;
  /** Any CSS colour. Default `'#55b29f'`. */
  color?: string;
  /**
   * `'image'` runs the image (WebGL only) or border on into the circle, `'color'`
   * keeps the circle in its colour. Default `'image'`.
   */
  circle?: 'image' | 'color';
  /**
   * Keeps the circle visible. `'invert'` inverts whatever is under it, `'switch'`
   * turns it dark or white over its own colour. Default `'invert'`.
   */
  contrast?: 'invert' | 'switch' | 'none';
  /** Size of the circle in px. Default 10. */
  radius?: number;
  /** How much the circle grows over links. Default 1.4. */
  linkScale?: number;
  /** Distance in px at which the goo snaps. Default 72. */
  release?: number;
  /** How far the circle trails the mouse. Default 28. */
  followMs?: number;
  /** How far the foot of the goo trails along the edge. Default 140. */
  slideMs?: number;
  /** Length of the snap and wobble. Default 480. */
  snapMs?: number;
  /** How many px of the image get pulled out, at most. Default 38. */
  pull?: number;
  /** How far into the image it bends, in px. Default 72. */
  pullDepth?: number;
  /** How far to either side of the goo it bends, in px. Default 56. */
  pullWidth?: number;
  /** Extra facts about one thumbnail. Runs several times per frame: keep it light. */
  describe?: (el: Element) => GooeyCursorDescription;
}

export interface GooeyCursor {
  /** Removes the cursor again. */
  (): void;
  /** Changes options on the go. For another `renderer` or `color`, create a new cursor. */
  update(options: Omit<GooeyCursorOptions, 'renderer' | 'color'>): void;
}

export const DEFAULTS: Required<GooeyCursorOptions>;

export function createGooeyCursor(options?: GooeyCursorOptions): GooeyCursor;
