"use client";

import { useEffect, useLayoutEffect } from "react";

/**
 * Hydration that runs before the browser paints.
 *
 * The demo store and JWT session hydrate from localStorage in an effect. With
 * a plain `useEffect` the browser can paint the seed-state UI first and then
 * swap in the persisted state, which shows up as a page flicker. A layout
 * effect performs that swap synchronously before paint. The isomorphic guard
 * avoids React's "useLayoutEffect does nothing on the server" warning during
 * prerendering.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
