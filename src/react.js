'use client';

// The cursor as a React component. Put it in the app once, on its own or
// around the app: it adds no element, and the cursor is for the whole page anyway.
import { createElement, Fragment, useEffect, useRef } from 'react';
import { createGooeyCursor, DEFAULTS } from './cursor.js';

export function GooeyCursor(props) {
  const cursor = useRef(null);
  // Every option, always in the same order. A prop that goes away is the default again.
  const options = Object.fromEntries(
    Object.entries(DEFAULTS).map(([name, value]) => [name, props[name] === undefined ? value : props[name]]),
  );
  const { renderer, color, ...live } = options;

  // These two need a new cursor
  useEffect(() => {
    cursor.current = createGooeyCursor(options);
    return () => {
      cursor.current();
      cursor.current = null;
    };
  }, [renderer, color]);

  useEffect(() => cursor.current.update(live), Object.values(live));

  return createElement(Fragment, null, props.children);
}
