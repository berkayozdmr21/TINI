/** Facts about the visitor's device, read once. */
export const env = {
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  touch: matchMedia('(pointer: coarse)').matches,
  debug: new URLSearchParams(location.search).has('debug'),
};
