import { expect, it } from "vitest";
import { DEFAULT_VIDEO_AMBIENT, readVideoAmbientSettings } from "./videoAmbientSettings";

it("defaults to the poster when there is no valid preference", () => {
  for (const raw of [null, "", "not JSON", "null", '["enabled"]', '{"enabled":"yes"}']) {
    expect(readVideoAmbientSettings(raw)).toEqual(DEFAULT_VIDEO_AMBIENT);
  }
});

it("restores and bounds saved Ambient settings", () => {
  expect(readVideoAmbientSettings('{"enabled":true,"strength":150,"spread":-10,"blur":34.6}'))
    .toEqual({ enabled: true, strength: 100, spread: 0, blur: 35 });
});
