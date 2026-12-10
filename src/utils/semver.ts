/** Compare "32.0.0" style versions: -1 if a < b, 0 if equal, 1 if a > b. */
export function compareVersions(a?: string | null, b?: string | null): number {
  const pa = String(a ?? "0").split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b ?? "0").split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
