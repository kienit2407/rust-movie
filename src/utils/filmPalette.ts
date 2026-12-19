type RGB = readonly [number, number, number];
export type FilmPalette = { accent: string; ink: string; rim: string; ambient: string };
export const neutralFilmPalette: FilmPalette = {
  accent: "#e9e5df", ink: "#141419", rim: "#e1d8d0", ambient: "#47444b",
};
const HUES = 18;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function toHsl([r, g, b]: RGB) {
  const x = r / 255, y = g / 255, z = b / 255;
  const hi = Math.max(x, y, z), lo = Math.min(x, y, z), delta = hi - lo;
  const light = (hi + lo) / 2;
  if (delta === 0) return { hue: 0, sat: 0, light };
  const arc = hi === x ? (y - z) / delta : hi === y ? (z - x) / delta + 2 : (x - y) / delta + 4;
  return { hue: ((arc * 60 + 360) % 360), sat: delta / (1 - Math.abs(2 * light - 1)), light };
}

function fromHsl(hue: number, sat: number, light: number): RGB {
  const f = (n: number) => {
    const k = (n + hue / 30) % 12, a = sat * Math.min(light, 1 - light);
    return Math.round((light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return [f(0), f(8), f(4)];
}

function luminance(rgb: RGB) {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const hex = (rgb: RGB) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");

/** Select a populated hue family; don't average opposite colours into mud. */
export function pickFilmPalette(rgba: ArrayLike<number>): FilmPalette {
  const buckets = Array.from({ length: HUES }, () => ({ vote: 0, red: 0, green: 0, blue: 0 }));
  let visible = 0, colored = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 190) continue;
    visible++;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const { hue, sat, light } = toHsl([r, g, b]);
    if (sat < 0.23 || light < 0.12 || light > 0.94) continue;
    colored++;
    const weight = (0.65 + 0.35 * sat) * (0.72 + 0.28 * (1 - Math.abs(2 * light - 1)));
    const bucket = buckets[Math.floor(hue / 360 * HUES)];
    bucket.vote += weight; bucket.red += weight * r; bucket.green += weight * g; bucket.blue += weight * b;
  }
  // A tiny logo should not colour an otherwise monochrome poster.
  if (colored < 4 || colored / visible < 0.08) return neutralFilmPalette;
  let best = 0, score = -1;
  for (let i = 0; i < HUES; i++) {
    const value = buckets[i].vote + 0.55 * (buckets[(i + HUES - 1) % HUES].vote + buckets[(i + 1) % HUES].vote);
    if (value > score) { score = value; best = i; }
  }
  const neighbors = [buckets[(best + HUES - 1) % HUES], buckets[best], buckets[(best + 1) % HUES]];
  const weight = neighbors.reduce((sum, b) => sum + b.vote, 0);
  const { hue, sat, light } = toHsl([
    neighbors.reduce((sum, b) => sum + b.red, 0) / weight,
    neighbors.reduce((sum, b) => sum + b.green, 0) / weight,
    neighbors.reduce((sum, b) => sum + b.blue, 0) / weight,
  ]);
  const tone = clamp(sat * 0.74, 0.32, 0.68);
  const darkInk: RGB = [20, 20, 25];
  let fillLight = clamp(0.64 + light * 0.17, 0.67, 0.8);
  let fill = fromHsl(hue, tone, fillLight);
  while ((luminance(fill) + 0.05) / (luminance(darkInk) + 0.05) < 4.7 && fillLight < 0.94) {
    fillLight += 0.025;
    fill = fromHsl(hue, tone, fillLight);
  }
  return {
    accent: hex(fill), ink: hex(darkInk),
    rim: hex(fromHsl(hue, tone * 0.58, 0.79)),
    ambient: hex(fromHsl(hue, clamp(tone * 1.1, 0.33, 0.72), 0.33)),
  };
}
