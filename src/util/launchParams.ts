export interface LaunchParams {
  test: boolean;
  seed: number;
}

/** `test` only for test=1. seed: decimal integer in [0, 4294967295], else 1. */
export function parseLaunchParams(search: string): LaunchParams {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed = 1;
  if (raw !== null && /^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n <= 4294967295) seed = n;
  }
  return { test: p.get('test') === '1', seed };
}
