import { describe, expect, it } from "vitest";
import { activeFilmSource, filmSources, isStandaloneFilm } from "./filmSources";
import { resolveWatchSelection } from "./watchSelection";

const entry = (name: string, url: string) => ({ name, slug: name, filename: "", linkEmbed: "", linkM3u8: url });
const conan = { movieType: "hoathinh", episodeCurrent: "Full", episodeTotal: "1", episodes: [
  { serverName: "Vietsub + Lồng Tiếng", serverData: [entry("Full", "/fixture/sub.m3u8"), entry("Lồng Tiếng", "/fixture/dub.m3u8")] },
] };
describe("full-length movie language editions", () => {
  it("splits Conan's grouped language versions without changing raw indexes or history", () => {
    expect(isStandaloneFilm(conan)).toBe(true);
    const sources = filmSources(conan);
    expect(sources).toEqual([{ label: "Phụ đề", server: 0, episode: 0 }, { label: "Lồng tiếng", server: 0, episode: 1 }]);
    expect(activeFilmSource(sources, 0, 1)).toBe(1);
    expect(resolveWatchSelection(conan.episodes, 0, null, { lastServerIndex: 0, lastEpisodeIndex: 1, positionMs: 36000 })).toEqual({ server: 0, episode: 1, position: 36000 });
  });
  it("honors source arrays that already have separate language versions", () => {
    const movie = { ...conan, movieType: "single", episodes: [
      { serverName: "Vietsub", serverData: [entry("1", "/sub")] },
      { serverName: "Thuyết Minh", serverData: [entry("Full", "/narration")] },
    ] };
    expect(isStandaloneFilm(movie)).toBe(true);
    expect(filmSources(movie).map(({label,server,episode})=>[label,server,episode])).toEqual([["Phụ đề",0,0],["Thuyết minh",1,0]]);
  });
  it("does not fabricate an alternative from the declared language when only one entry is playable", () => {
    const movie = {...conan, episodes:[{serverName:"Vietsub + Lồng Tiếng",serverData:[entry("Full","/sub"),entry("Lồng Tiếng","")]}]};
    expect(filmSources(movie)).toHaveLength(1);
    expect(filmSources(movie)[0].episode).toBe(0);
  });
  it("does not guess which edition is Full when multiple formats remain", () => {
    const movie = {...conan, episodes:[{serverName:"Vietsub + Lồng Tiếng + Thuyết Minh",serverData:conan.episodes[0].serverData}]};
    expect(filmSources(movie)[0].label).toBe("Bản đầy đủ");
  });
  it("preserves standard series even with one released episode or missing type metadata", () => {
    const episodes=[{serverName:"Vietsub",serverData:[entry("1","/one"),entry("2","/two")]}];
    for(const movieType of ["series","hoathinh",""]) {
      const movie={...conan,movieType,episodeCurrent:"Tập 2",episodeTotal:"12",episodes};
      expect(isStandaloneFilm(movie)).toBe(false);
      expect(filmSources(movie)).toEqual([{label:"Vietsub",server:0,episode:null}]);
    }
    expect(isStandaloneFilm({...conan,movieType:"series",episodes:[{serverName:"Vietsub",serverData:[entry("1","/one")]}]})).toBe(false);
  });
  it("never hides a real numbered sequence even with inconsistent Full metadata", () => {
    expect(isStandaloneFilm({...conan,episodes:[{serverName:"Vietsub",serverData:[entry("1","/one"),entry("2","/two")]}]})).toBe(false);
  });
});
