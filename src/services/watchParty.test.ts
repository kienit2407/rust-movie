import { describe, expect, it } from "vitest";
import { formatPartyCountdown, parsePartyInvite, partyShareUrl, playbackPosition } from "./watchParty";

describe("watch party clock and invitations", () => {
  const code = "12572398-c776-48ac-8aaf-dbac2c121e18";
  it("accepts only a room UUID or a real room route in an invite", () => {
    expect(parsePartyInvite(code.toUpperCase())).toBe(code);
    expect(parsePartyInvite(`https://rustmovie.cv/#/xem-chung/${code}`)).toBe(code);
    expect(parsePartyInvite(`https://example.com/#/phim/${code}`)).toBeNull();
    expect(parsePartyInvite("https://example.com/join")).toBeNull();
  });
  it("creates crawlable invitation URLs and still accepts old ones", () => {
    const url = partyShareUrl(code.toUpperCase(), "https://rustmovie.cv/");
    expect(url).toBe(`https://rustmovie.cv/ve-moi.html?phong=${code}`);
    expect(parsePartyInvite(url)).toBe(code);
    expect(parsePartyInvite("https://rustmovie.cv/ve-moi.html?phong=https://example.com")).toBeNull();
    expect(parsePartyInvite(`https://rustmovie.cv/other.html?phong=${code}`)).toBeNull();
    expect(() => partyShareUrl("not-a-room", "https://rustmovie.cv/")).toThrow();
  });
  it("moves only a playing clock and never runs backward before the anchor", () => {
    const start = Date.parse("2026-12-19T13:00:00Z");
    const playback = { playing: true, positionSeconds: 7, updatedAt: new Date(start).toISOString() };
    expect(playbackPosition(playback, start + 2400)).toBeCloseTo(9.4);
    expect(playbackPosition(playback, start - 2400)).toBe(7);
    expect(playbackPosition({ ...playback, playing: false }, start + 50000)).toBe(7);
    expect(formatPartyCountdown(3660100)).toBe("01:01:01");
  });
});
