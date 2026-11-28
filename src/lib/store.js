// Shared mutable state read by the 3D scene each frame (no React re-renders).
export const store = {
  section: 0,
  velocity: 0,
  mouse: { x: 0, y: 0 },
  ready: false,
}

export const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const isCoarse = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches
