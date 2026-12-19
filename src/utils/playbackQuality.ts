/** Pick a real initial rendition; Auto still adapts to the connection afterward. */
export function initialHlsLevel(preference: string, heights: readonly number[]): number {
  const preferredHeight = /^(480|720|1080)p$/.exec(preference)?.[1];
  if (!preferredHeight || heights.length < 2) return -1;
  const available = heights.flatMap((height, index) =>
    Number.isFinite(height) && height > 0 ? [{ height, index }] : [],
  ).sort((a, b) => a.height - b.height);
  if (!available.length) return -1;
  return (available.filter((level) => level.height <= Number(preferredHeight)).at(-1) ?? available[0]).index;
}
