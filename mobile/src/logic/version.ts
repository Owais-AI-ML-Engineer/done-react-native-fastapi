/** Compares versions like "1.10.0" number by number. */
export function isNewer(version: string, current: string): boolean {
  const [a, b] = [version, current].map((v) => v.split('.').map((part) => Number(part) || 0));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}
