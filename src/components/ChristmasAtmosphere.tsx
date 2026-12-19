import type { CSSProperties } from "react";
import "../styles/christmas-atmosphere.css";

const flakes = Array.from({ length: 48 }, (_, i) => {
  const foreground = i % 7 === 0;
  const period = 11 + (i * 7) % 13;
  const size = foreground ? 5 + i % 3 : 1.5 + (i % 5) * .6;
  return {
    "--flake-x": `${1 + ((i * 61 + 21) % 98)}%`,
    "--flake-size": `${size}px`,
    "--flake-period": `${period}s`,
    "--flake-phase": `-${period * ((i * 37) % 97) / 97}s`,
    "--flake-wind": `${(i % 2 ? -1 : 1) * (18 + (i * 19) % 70)}px`,
    "--flake-opacity": foreground ? .73 : .3 + (i % 6) * .085,
    "--flake-static-y": `${4 + ((i * 29 + 7) % 88)}%`,
  } as CSSProperties;
});

export function ChristmasAtmosphere({ theater }: { theater: boolean }) {
  return <div className="christmas-atmosphere" data-theater-snow={theater || undefined} aria-hidden="true">
    <div className="christmas-atmosphere__frost" />
    <div className="christmas-atmosphere__flakes">
      {flakes.map((style, i) => <i className="christmas-atmosphere__flake" key={i} style={style} />)}
    </div>
    {!theater && <>
      <div className="christmas-atmosphere__bough christmas-atmosphere__bough--left" />
      <div className="christmas-atmosphere__bough christmas-atmosphere__bough--right" />
    </>}
  </div>;
}
