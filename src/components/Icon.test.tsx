import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Icon, { Film, Heart, Play, ThumbsUpIcon, TicketIcon } from "./Icon";
import { rustMovieArt } from "./rust-movie-icon-art";

describe("RustMovie icon artwork", () => {
  it("provides a nonempty vector for every enabled mark", () => {
    for (const name of Object.keys(rustMovieArt) as Array<keyof typeof rustMovieArt>) {
      expect(renderToStaticMarkup(createElement(Icon, { name }))).toMatch(/<path d="?M|<path d="?m/u);
    }
  });

  it("keeps decorative icons out of the accessible name, unless explicitly labeled", () => {
    expect(renderToStaticMarkup(createElement(Film, { size: 18 }))).toContain('aria-hidden="true"');
    const labeled = renderToStaticMarkup(createElement(Film, { "aria-label": "Phim" }));
    expect(labeled).toContain('role="img"');
    expect(labeled).not.toContain('aria-hidden="true"');
  });

  it("renders ticket detail as a second layer and honors CSS fill overrides on play", () => {
    expect(renderToStaticMarkup(createElement(TicketIcon, { weight: "duotone" }))).toContain('data-rust-icon="ticket"');
    const play = renderToStaticMarkup(createElement(Play, { className: "fill-black" }));
    expect(play).toContain('class="rust-icon fill-black"');
    expect(play).not.toContain('<path fill="currentColor"');
  });

  it("distinguishes selected favorite/like states from the outline state", () => {
    for (const Component of [Heart, ThumbsUpIcon]) {
      const regular = renderToStaticMarkup(createElement(Component, { weight: "regular" }));
      const filled = renderToStaticMarkup(createElement(Component, { weight: "fill" }));
      expect(regular).toContain('stroke="currentColor"');
      expect(filled).not.toContain('stroke="currentColor"');
    }
    expect(renderToStaticMarkup(createElement(Heart, { className: "fill-current" }))).not.toContain('stroke="currentColor"');
  });
});
