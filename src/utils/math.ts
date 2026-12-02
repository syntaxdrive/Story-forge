export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * Deterministic pseudo-random wave based on continuous time and frequency.
 * Reproducible at any arbitrary timestamp without mutable RNG state.
 */
export function deterministicNoise1D(t: number, seed = 1.0): number {
  return (
    Math.sin(t * 17.3 + seed * 3.1) * 0.5 +
    Math.sin(t * 31.7 + seed * 7.4) * 0.3 +
    Math.sin(t * 53.1 + seed * 11.9) * 0.2
  );
}
