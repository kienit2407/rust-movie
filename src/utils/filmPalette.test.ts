import { describe, expect, it } from "vitest";
import { neutralFilmPalette, pickFilmPalette } from "./filmPalette";

const sample = (...entries: [number, number, number, number, number][]) => new Uint8ClampedArray(entries.flatMap(([r,g,b,a,n]) => Array.from({ length:n }, () => [r,g,b,a]).flat()));
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luma = (hex: string) => channels(hex).map(n => n/255 <= 0.04045 ? n/255/12.92 : ((n/255+0.055)/1.055)**2.4).reduce((sum,v,i)=> sum+v*[0.2126,0.7152,0.0722][i],0);

describe("film poster color", () => {
  it("ignores clear pixels and tiny bright logos on monochrome art", () => {
    expect(pickFilmPalette(sample([100,100,100,255,100], [250,30,50,255,4], [0,0,255,0,100]))).toEqual(neutralFilmPalette);
    expect(pickFilmPalette(sample([0,0,0,0,50]))).toEqual(neutralFilmPalette);
  });
  it("preserves the leading hue rather than averaging red with blue", () => {
    const red = channels(pickFilmPalette(sample([179,26,31,255,70], [100,45,255,255,25])).accent);
    const blue = channels(pickFilmPalette(sample([20,61,185,255,70], [255,59,18,255,25])).accent);
    expect(red[0]).toBeGreaterThan(red[2] + 35);
    expect(blue[2]).toBeGreaterThan(blue[0] + 35);
  });
  it("keeps the ink readable against brightened accents across hues", () => {
    for (const rgb of [[200,39,55], [220,160,30], [35,180,40], [32,190,190], [32,48,200], [170,37,186]]) {
      const theme = pickFilmPalette(sample([rgb[0], rgb[1], rgb[2], 255, 32]));
      expect((luma(theme.accent) + 0.05) / (luma(theme.ink) + 0.05)).toBeGreaterThanOrEqual(4.7);
    }
  });
});
