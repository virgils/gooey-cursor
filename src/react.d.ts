import type { ReactElement, ReactNode } from 'react';
import type { GooeyCursorOptions } from './cursor.js';

export interface GooeyCursorProps extends GooeyCursorOptions {
  children?: ReactNode;
}

/** The cursor as a component. Put it in the app once, on its own or around the app. Changed props apply live. */
export function GooeyCursor(props: GooeyCursorProps): ReactElement;
